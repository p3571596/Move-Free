begin;
-- Operator-only, per-record handoff. Changing the patient owner alone never transfers old media.
create table private.movement_handoff_grants (
 submission_id uuid not null references public.movement_video_submissions(id),
 clinician_id uuid not null references auth.users(id),
 reason text not null check(length(trim(reason)) between 1 and 1000),
 authorized_at timestamptz not null default now(),
 primary key(submission_id,clinician_id)
);
alter table private.movement_handoff_grants enable row level security;
revoke all on private.movement_handoff_grants from public,anon,authenticated;
create function private.audit_movement_handoff() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.movement_access_audit(submission_id,actor_id,event,detail) values(coalesce(new.submission_id,old.submission_id),auth.uid(),'handoff_access_changed',jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new),'session_user',session_user));
 return coalesce(new,old);
end $$;
revoke all on function private.audit_movement_handoff() from public,anon,authenticated;
create trigger movement_handoff_audit after insert or update or delete on private.movement_handoff_grants for each row execute function private.audit_movement_handoff();
create function private.authorize_movement_handoff(p_submission uuid,p_recipient uuid,p_reason text) returns void language plpgsql security invoker set search_path='' as $$
declare s public.movement_video_submissions;
begin
 if nullif(trim(p_reason),'') is null then raise exception 'Document the approved treatment handoff'; end if;
 select * into s from public.movement_video_submissions where id=p_submission for update;
 if s.id is null or not exists(select 1 from public.patients p join auth.users u on u.id=p.clinician_id join private.movement_pilot_grants g on g.patient_id=p.id
 where p.id=s.patient_id and p.clinician_id=p_recipient and p.status='active' and u.email_confirmed_at is not null and g.clinician_id=p_recipient and g.enabled and g.synthetic_only and g.expires_at>now()) then raise exception 'Verified active receiving clinician and operator pilot grant required'; end if;
 insert into private.movement_handoff_grants(submission_id,clinician_id,reason) values(p_submission,p_recipient,trim(p_reason))
 on conflict(submission_id,clinician_id) do update set reason=excluded.reason,authorized_at=now();
end $$;
revoke all on function private.authorize_movement_handoff(uuid,uuid,text) from public,anon,authenticated;
create or replace function private.movement_can_read(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.movement_video_submissions s join public.patients p on p.id=s.patient_id
 where s.id=p_id and private.movement_enabled(s.patient_id)
 and ((s.patient_user_id=auth.uid() and p.patient_profile_id=auth.uid())
 or (p.clinician_id=auth.uid() and (s.clinician_id=auth.uid() or exists(select 1 from private.movement_handoff_grants g where g.submission_id=s.id and g.clinician_id=auth.uid())))))
$$;
alter policy movement_notes_clinician_only on public.movement_video_reviews using (
 private.movement_can_read(submission_id) and exists(select 1 from public.movement_video_submissions s join public.patients p on p.id=s.patient_id where s.id=submission_id and p.clinician_id=(select auth.uid()))
);
create or replace function private.review_movement_video(p_id uuid,p_request uuid,p_action text,p_observations text,p_feedback text) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions; prior private.movement_review_events; mid uuid;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or not exists(select 1 from public.patients p where p.id=s.patient_id and p.clinician_id=auth.uid()) or not private.movement_can_read(p_id) or s.state='uploading' or s.retention_state<>'preserved' then raise exception 'Treating clinician access required'; end if;
 if p_request is null or p_action is null or p_action not in ('draft','reviewed','feedback_sent','additional_video_requested') or p_observations is null or p_feedback is null or length(p_observations)>4000 or length(p_feedback)>4000 then raise exception 'Invalid review'; end if;
 select * into prior from private.movement_review_events where request_id=p_request;
 if prior.request_id is not null then
  if prior.submission_id<>p_id or prior.clinician_id<>auth.uid() or prior.action<>p_action or prior.observations<>p_observations or prior.feedback<>p_feedback then raise exception 'Request conflict'; end if;
  return;
 end if;
 insert into public.movement_video_reviews(submission_id,clinician_id,observations,draft_feedback) values(p_id,auth.uid(),p_observations,p_feedback)
 on conflict(submission_id) do update set clinician_id=excluded.clinician_id,observations=excluded.observations,draft_feedback=excluded.draft_feedback,updated_at=now();
 if p_action in ('feedback_sent','additional_video_requested') then
  if nullif(trim(p_feedback),'') is null then raise exception 'Patient-facing feedback required'; end if;
  mid=gen_random_uuid();
  insert into public.care_messages(id,patient_id,author_id,body,kind,movement_submission_id) values(mid,s.patient_id,auth.uid(),trim(p_feedback),'clinician_message',p_id);
 end if;
 if p_action<>'draft' then update public.movement_video_submissions set state=p_action,reviewed_at=now(),reviewed_by=auth.uid() where id=p_id; end if;
 insert into private.movement_review_events(request_id,submission_id,clinician_id,action,observations,feedback,message_id) values(p_request,p_id,auth.uid(),p_action,p_observations,p_feedback,mid);
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'review_'||p_action);
end $$;

commit;
