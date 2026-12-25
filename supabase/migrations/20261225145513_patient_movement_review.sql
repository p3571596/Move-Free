begin;
-- Separate from instructional/AI assets. Migration enables nobody.
create table private.movement_pilot_grants (
 patient_id uuid primary key references public.patients(id),
 clinician_id uuid not null references auth.users(id),
 enabled boolean not null default false,
 synthetic_only boolean not null default true check(synthetic_only),
 expires_at timestamptz not null,
 reason text not null check(length(trim(reason))>0),
 max_seconds integer not null default 30 check(max_seconds between 1 and 60),
 max_bytes integer not null default 26214400 check(max_bytes between 1 and 26214400)
);
create table private.movement_access_audit (
 id bigint generated always as identity primary key,
 submission_id uuid, patient_id uuid, actor_id uuid, event text not null,
 occurred_at timestamptz not null default now(), operator_name text not null default current_user,
 detail jsonb not null default '{}'
);
alter table private.movement_pilot_grants enable row level security;
alter table private.movement_access_audit enable row level security;
revoke all on private.movement_pilot_grants,private.movement_access_audit from public,anon,authenticated;
create function private.audit_movement_grant() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.movement_access_audit(patient_id,actor_id,event,detail) values(coalesce(new.patient_id,old.patient_id),auth.uid(),'pilot_access_changed',jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new),'session_user',session_user));
 return coalesce(new,old);
end $$;
revoke all on function private.audit_movement_grant() from public,anon,authenticated;
create trigger movement_grant_audit after insert or update or delete on private.movement_pilot_grants for each row execute function private.audit_movement_grant();
create function private.movement_enabled(p_patient uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists (
 select 1 from private.movement_pilot_grants g join public.patients p on p.id=g.patient_id
 join auth.users c on c.id=g.clinician_id join auth.users u on u.id=auth.uid()
 where g.patient_id=p_patient and g.enabled and g.synthetic_only and g.expires_at>now()
 and p.clinician_id=g.clinician_id and p.status='active' and c.email_confirmed_at is not null and u.email_confirmed_at is not null
 and (p.patient_profile_id=auth.uid() or p.clinician_id=auth.uid())
 )
$$;
create function private.movement_video_config(p_patient uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when private.movement_enabled(p_patient) then
 (select jsonb_build_object('enabled',true,'max_seconds',g.max_seconds,'max_bytes',g.max_bytes,'consent_version','movement-synthetic-v1',
 'notice','Synthetic test recordings only. This recording is for optional asynchronous exercise feedback by your specifically assigned treating therapist. It is stored privately in Move Free’s Supabase storage. The pilot preserves submissions and feedback until an operator reviews a deletion request; no automatic deletion or practice retention period is approved. Do not include real patient information. Contact your clinic or use Request deletion / withdraw consent to withdraw optional sharing or request deletion; required clinical record retention may prevent immediate deletion. Keep other people and identifying background details out of view. A separate practice-approved notice is required before real-patient use.')
 from private.movement_pilot_grants g where g.patient_id=p_patient) else jsonb_build_object('enabled',false) end
$$;
create function public.movement_video_config(p_patient uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.movement_video_config(p_patient)$$;

create table public.movement_video_submissions (
 id uuid primary key,
 patient_id uuid not null references public.patients(id),
 patient_user_id uuid not null references auth.users(id),
 clinician_id uuid not null references auth.users(id),
 -- Identifiers remain when an assignment is removed. Immutable snapshot preserves evidence.
 program_exercise_id uuid not null,exercise_id uuid not null,
 object_path text not null unique check(object_path=id::text||'/source'),
 state text not null default 'uploading' check(state in ('uploading','awaiting_review','reviewed','feedback_sent','additional_video_requested')),
 mime_type text not null check(mime_type in ('video/mp4','video/webm','video/quicktime')),
 byte_size integer not null check(byte_size between 1 and 26214400),
 duration_seconds numeric not null check(duration_seconds>0 and duration_seconds<=60),
 prescription_snapshot jsonb not null,
 question text not null default '' check(length(question)<=2000),
 camera_view text not null default 'unknown' check(camera_view in ('unknown','front','side','rear','other')),
 recorded_at timestamptz,
 consent_version text not null check(consent_version='movement-synthetic-v1'),
 consented_at timestamptz not null default now(),created_at timestamptz not null default now(),submitted_at timestamptz,
 reviewed_at timestamptz,reviewed_by uuid references auth.users(id),
 retention_state text not null default 'preserved' check(retention_state in ('preserved','deletion_requested','deleted')),
 deletion_requested_at timestamptz,
 check((state='uploading' and submitted_at is null) or (state<>'uploading' and submitted_at is not null))
);
create index movement_patient_time on public.movement_video_submissions(patient_id,created_at desc);
create index movement_clinician_queue on public.movement_video_submissions(clinician_id,submitted_at) where state='awaiting_review';
create index movement_exercise_history on public.movement_video_submissions(patient_id,exercise_id,submitted_at desc);
create table public.movement_video_reviews (
 id uuid primary key default gen_random_uuid(),submission_id uuid not null unique references public.movement_video_submissions(id),
 clinician_id uuid not null references auth.users(id),observations text not null default '' check(length(observations)<=4000),
 draft_feedback text not null default '' check(length(draft_feedback)<=4000),updated_at timestamptz not null default now()
);
create table private.movement_review_events (
 request_id uuid primary key,submission_id uuid not null references public.movement_video_submissions(id),
 clinician_id uuid not null references auth.users(id),action text not null,observations text not null,feedback text not null,
 message_id uuid,created_at timestamptz not null default now()
);
alter table private.movement_review_events enable row level security;
revoke all on private.movement_review_events from public,anon,authenticated;
alter table public.movement_video_submissions enable row level security;
alter table public.movement_video_reviews enable row level security;
revoke all on public.movement_video_submissions,public.movement_video_reviews from public,anon,authenticated;
grant select on public.movement_video_submissions,public.movement_video_reviews to authenticated;
create function private.movement_can_read(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.movement_video_submissions s
 join public.patients p on p.id=s.patient_id
 where s.id=p_id and private.movement_enabled(s.patient_id)
 and ((s.patient_user_id=auth.uid() and p.patient_profile_id=auth.uid())
 or (s.clinician_id=auth.uid() and p.clinician_id=auth.uid())))
$$;
create policy movement_exact_recipient on public.movement_video_submissions for select to authenticated using(private.movement_can_read(id));
create policy movement_notes_clinician_only on public.movement_video_reviews for select to authenticated using(clinician_id=(select auth.uid()) and private.movement_can_read(submission_id));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('patient-movement-private','patient-movement-private',false,26214400,array['video/mp4','video/webm','video/quicktime']);
create policy movement_reserved_upload on storage.objects for insert to authenticated with check (
 bucket_id='patient-movement-private' and exists(select 1 from public.movement_video_submissions s where s.object_path=name and s.patient_user_id=(select auth.uid()) and s.state='uploading' and s.created_at>now()-interval '2 hours' and s.retention_state='preserved')
);
create policy movement_private_download on storage.objects for select to authenticated using (
 bucket_id='patient-movement-private' and storage.allow_any_operation(array['object.get_authenticated','object.get_authenticated_info'])
 and exists(select 1 from public.movement_video_submissions s where s.object_path=name and s.state<>'uploading' and s.retention_state='preserved')
);
-- No browser list/sign/delete/update policies. Authenticated downloads recheck RLS.

create function private.begin_movement_video(p_id uuid,p_patient uuid,p_assignment uuid,p_mime text,p_bytes integer,p_duration numeric,p_question text,p_view text,p_consent text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.patients; x public.home_program_exercises; h public.home_programs; ex public.exercises; g private.movement_pilot_grants; existing public.movement_video_submissions;
begin
 if auth.uid() is null or not private.movement_enabled(p_patient) then raise exception 'Movement pilot unavailable'; end if;
 select * into p from public.patients where id=p_patient for update;
 if p.patient_profile_id is distinct from auth.uid() then raise exception 'Only the submitting patient may upload'; end if;
 select * into existing from public.movement_video_submissions where id=p_id;
 if existing.id is not null then
  if existing.patient_user_id<>auth.uid() or existing.patient_id<>p_patient or existing.program_exercise_id<>p_assignment or existing.clinician_id<>p.clinician_id or existing.mime_type<>p_mime or existing.byte_size<>p_bytes or existing.duration_seconds<>p_duration or existing.question<>trim(coalesce(p_question,'')) or existing.camera_view<>p_view or existing.consent_version<>p_consent or existing.retention_state<>'preserved' then raise exception 'Retry does not match reservation'; end if;
  return existing.id;
 end if;
 select * into g from private.movement_pilot_grants where patient_id=p_patient;
 if p_id is null or p_consent is distinct from 'movement-synthetic-v1' or p_bytes is null or p_bytes<1 or p_bytes>g.max_bytes or p_duration is null or p_duration<=0 or p_duration>g.max_seconds then raise exception 'Consent or media limits invalid'; end if;
 if (select count(*) from public.movement_video_submissions where patient_id=p_patient and created_at>now()-interval '1 day')>=10 then raise exception 'Daily submission limit reached'; end if;
 select * into x from public.home_program_exercises where id=p_assignment for share;
 select * into h from public.home_programs where id=x.home_program_id for share;
 if x.id is null or h.status is distinct from 'active' or not exists(select 1 from public.episodes e where e.id=h.episode_id and e.patient_id=p_patient and e.status='active') then raise exception 'Active assigned exercise required'; end if;
 select * into ex from public.exercises where id=x.exercise_id;
 insert into public.movement_video_submissions(id,patient_id,patient_user_id,clinician_id,program_exercise_id,exercise_id,object_path,mime_type,byte_size,duration_seconds,prescription_snapshot,question,camera_view,consent_version)
 values(p_id,p_patient,auth.uid(),p.clinician_id,x.id,x.exercise_id,p_id::text||'/source',p_mime,p_bytes,p_duration,
 jsonb_build_object('exercise_name',ex.name,'assignment',to_jsonb(x),'prescription',to_jsonb(x)->'prescription','program_version',h.updated_at,'progression_plan',to_jsonb(h)->'progression_plan','snapshot_at',now()),trim(coalesce(p_question,'')),p_view,p_consent);
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,p_patient,auth.uid(),'upload_reserved');
 return p_id;
end $$;
create function public.begin_movement_video(p_id uuid,p_patient uuid,p_assignment uuid,p_mime text,p_bytes integer,p_duration numeric,p_question text,p_view text,p_consent text) returns uuid language sql security invoker set search_path='' as $$select private.begin_movement_video(p_id,p_patient,p_assignment,p_mime,p_bytes,p_duration,p_question,p_view,p_consent)$$;

create function private.submit_movement_video(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or s.patient_user_id is distinct from auth.uid() or not private.movement_can_read(p_id) or s.retention_state<>'preserved' then raise exception 'Access denied'; end if;
 if s.state<>'uploading' then return; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='patient-movement-private' and o.name=s.object_path and (o.metadata->>'size')::bigint=s.byte_size and o.metadata->>'mimetype'=s.mime_type) then raise exception 'Upload verification failed'; end if;
 update public.movement_video_submissions set state='awaiting_review',submitted_at=now() where id=p_id;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'submitted');
end $$;
create function public.submit_movement_video(p_id uuid) returns void language sql security invoker set search_path='' as $$select private.submit_movement_video(p_id)$$;

alter table public.care_messages add column movement_submission_id uuid references public.movement_video_submissions(id);
-- Linked messages inherit the exact media recipient boundary even after a handoff.
create policy movement_message_exact_recipient on public.care_messages as restrictive for select to authenticated using(movement_submission_id is null or private.movement_can_read(movement_submission_id));
create policy movement_message_server_publish on public.care_messages as restrictive for insert to authenticated with check(movement_submission_id is null);
-- Clinician accounts need not have an optional profiles row.
alter table public.care_messages drop constraint care_messages_author_id_fkey;
alter table public.care_messages add constraint care_messages_author_id_fkey foreign key(author_id) references auth.users(id);

create function private.review_movement_video(p_id uuid,p_request uuid,p_action text,p_observations text,p_feedback text) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions; prior private.movement_review_events; mid uuid;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or s.clinician_id is distinct from auth.uid() or not private.movement_can_read(p_id) or s.state='uploading' or s.retention_state<>'preserved' then raise exception 'Treating clinician access required'; end if;
 if p_request is null or p_action is null or p_action not in ('draft','reviewed','feedback_sent','additional_video_requested') or p_observations is null or p_feedback is null or length(p_observations)>4000 or length(p_feedback)>4000 then raise exception 'Invalid review'; end if;
 select * into prior from private.movement_review_events where request_id=p_request;
 if prior.request_id is not null then
  if prior.submission_id<>p_id or prior.clinician_id<>auth.uid() or prior.action<>p_action or prior.observations<>p_observations or prior.feedback<>p_feedback then raise exception 'Request conflict'; end if;
  return;
 end if;
 insert into public.movement_video_reviews(submission_id,clinician_id,observations,draft_feedback) values(p_id,auth.uid(),p_observations,p_feedback)
 on conflict(submission_id) do update set observations=excluded.observations,draft_feedback=excluded.draft_feedback,updated_at=now();
 if p_action in ('feedback_sent','additional_video_requested') then
  if nullif(trim(p_feedback),'') is null then raise exception 'Patient-facing feedback required'; end if;
  mid=gen_random_uuid();
  insert into public.care_messages(id,patient_id,author_id,body,kind,movement_submission_id) values(mid,s.patient_id,auth.uid(),trim(p_feedback),'clinician_message',p_id);
 end if;
 if p_action<>'draft' then update public.movement_video_submissions set state=p_action,reviewed_at=now(),reviewed_by=auth.uid() where id=p_id; end if;
 insert into private.movement_review_events(request_id,submission_id,clinician_id,action,observations,feedback,message_id) values(p_request,p_id,auth.uid(),p_action,p_observations,p_feedback,mid);
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'review_'||p_action);
end $$;
create function public.review_movement_video(p_id uuid,p_request uuid,p_action text,p_observations text,p_feedback text) returns void language sql security invoker set search_path='' as $$select private.review_movement_video(p_id,p_request,p_action,p_observations,p_feedback)$$;

create function private.request_movement_deletion(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or s.patient_user_id is distinct from auth.uid() or not private.movement_can_read(p_id) then raise exception 'Patient access required'; end if;
 update public.movement_video_submissions set deletion_requested_at=coalesce(deletion_requested_at,now()),retention_state='deletion_requested' where id=p_id;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'deletion_requested');
end $$;
create function public.request_movement_deletion(p_id uuid) returns void language sql security invoker set search_path='' as $$select private.request_movement_deletion(p_id)$$;
create function private.authorize_movement_playback(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;
begin
 if auth.uid() is null or not private.movement_can_read(p_id) then raise exception 'Access denied'; end if;
 select * into s from public.movement_video_submissions where id=p_id;
 if s.state='uploading' or s.retention_state<>'preserved' then raise exception 'Playback unavailable'; end if;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'playback_authorized');
 return true;
end $$;
create function public.authorize_movement_playback(p_id uuid) returns boolean language sql security invoker set search_path='' as $$select private.authorize_movement_playback(p_id)$$;

-- Explicit allowlist of function privileges; no PUBLIC defaults.
revoke all on function private.movement_enabled(uuid),private.movement_can_read(uuid),private.movement_video_config(uuid),public.movement_video_config(uuid),private.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text),public.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text),private.submit_movement_video(uuid),public.submit_movement_video(uuid),private.review_movement_video(uuid,uuid,text,text,text),public.review_movement_video(uuid,uuid,text,text,text),private.request_movement_deletion(uuid),public.request_movement_deletion(uuid),private.authorize_movement_playback(uuid),public.authorize_movement_playback(uuid) from public,anon;
grant execute on function private.movement_enabled(uuid),private.movement_can_read(uuid),private.movement_video_config(uuid),public.movement_video_config(uuid),private.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text),public.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text),private.submit_movement_video(uuid),public.submit_movement_video(uuid),private.review_movement_video(uuid,uuid,text,text,text),public.review_movement_video(uuid,uuid,text,text,text),private.request_movement_deletion(uuid),public.request_movement_deletion(uuid),private.authorize_movement_playback(uuid),public.authorize_movement_playback(uuid) to authenticated;
commit;
