begin;
-- These records document evidence; migration never claims that an agreement is signed.
create table private.movement_practice_policy (
 id boolean primary key default true check(id), legal_name text not null default 'PYH labs', jurisdiction text not null default 'MA, USA',
 privacy_contact text, consent_version text not null default 'movement-ma-draft-v1', consent_notice text,
 retention_policy_reference text, consent_approved boolean not null default false,
 vercel_baa_verified boolean not null default false, supabase_baa_verified boolean not null default false,
 high_compliance_verified boolean not null default false, media_backup_verified boolean not null default false,
 minor_consent_workflow_verified boolean not null default false, professional_review_verified boolean not null default false,
 evidence jsonb not null default '{}', approved_at timestamptz,
 check(not consent_approved or (nullif(trim(privacy_contact),'') is not null and nullif(trim(consent_notice),'') is not null and nullif(trim(retention_policy_reference),'') is not null and approved_at is not null))
);
insert into private.movement_practice_policy(id) values(true);
create table private.movement_consent_authorizations (
 patient_id uuid primary key references public.patients(id), consenting_user_id uuid not null references auth.users(id),
 basis text not null check(basis in ('adult_self','verified_representative','minor_self_authorized')),
 verified_by uuid not null references auth.users(id), verified_at timestamptz not null default now(), expires_at timestamptz not null,
 document_reference text not null check(length(trim(document_reference))>0)
);
create table private.movement_worker_credentials (id boolean primary key default true check(id),secret_hash text not null check(length(secret_hash)=64),snapshot_id text,snapshot_built_at timestamptz,snapshot_expires_at timestamptz);
create table private.movement_media_jobs (
 submission_id uuid primary key references public.movement_video_submissions(id),
 status text not null default 'pending' check(status in ('pending','checking','clean','rejected')),
 lease uuid, lease_until timestamptz, attempts integer not null default 0,
 checked_at timestamptz, result_code text, scanner_snapshot text, sha256 text,
 signature_updated_at timestamptz, detected_duration numeric, detected_mime text
);
alter table private.movement_practice_policy enable row level security;
alter table private.movement_consent_authorizations enable row level security;
alter table private.movement_worker_credentials enable row level security;
alter table private.movement_media_jobs enable row level security;
revoke all on private.movement_practice_policy,private.movement_consent_authorizations,private.movement_worker_credentials,private.movement_media_jobs from public,anon,authenticated;
create function private.audit_movement_readiness() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.movement_access_audit(patient_id,actor_id,event,detail) values(case when tg_table_name='movement_consent_authorizations' then coalesce(to_jsonb(new)->>'patient_id',to_jsonb(old)->>'patient_id')::uuid else null end,auth.uid(),tg_table_name||'_changed',jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new),'session_user',session_user));return coalesce(new,old);
end $$;
revoke all on function private.audit_movement_readiness() from public,anon,authenticated;
create trigger movement_policy_audit after insert or update or delete on private.movement_practice_policy for each row execute function private.audit_movement_readiness();
create trigger movement_consent_authorization_audit after insert or update or delete on private.movement_consent_authorizations for each row execute function private.audit_movement_readiness();
create function private.movement_clinical_ready() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select consent_approved and vercel_baa_verified and supabase_baa_verified and high_compliance_verified and media_backup_verified and minor_consent_workflow_verified and professional_review_verified and approved_at is not null from private.movement_practice_policy where id),false)
$$;
revoke all on function private.movement_clinical_ready() from public,anon,authenticated;
alter table private.movement_pilot_grants drop constraint movement_pilot_grants_synthetic_only_check;
create or replace function private.movement_enabled(p_patient uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from private.movement_pilot_grants g join public.patients p on p.id=g.patient_id
 join auth.users c on c.id=g.clinician_id join auth.users u on u.id=auth.uid()
 where g.patient_id=p_patient and g.enabled and g.expires_at>now() and p.clinician_id=g.clinician_id and p.status in ('active','needs_review')
 and c.email_confirmed_at is not null and u.email_confirmed_at is not null and (p.patient_profile_id=auth.uid() or p.clinician_id=auth.uid())
 and (g.synthetic_only or (private.movement_clinical_ready() and exists(select 1 from private.movement_consent_authorizations a where a.patient_id=p.id and a.consenting_user_id=p.patient_profile_id and a.expires_at>now()))))
$$;
-- Policy content is exposed only to the already authorized recipient.
create or replace function private.movement_video_config(p_patient uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when not private.movement_enabled(p_patient) then jsonb_build_object('enabled',false) else
 (select jsonb_build_object('enabled',true,'mode',case when g.synthetic_only then 'synthetic' else 'clinical' end,'max_seconds',g.max_seconds,'max_bytes',g.max_bytes,'practice_name',p.legal_name,
 'consent_version',case when g.synthetic_only then 'movement-synthetic-v1' else p.consent_version end,
 'notice',case when g.synthetic_only then 'Synthetic testing only. Share an optional exercise recording privately with the specifically assigned treating therapist. No real patient information. Recordings and feedback are preserved pending operator review of any deletion request. Contact your clinic or use Request deletion / withdraw consent; clinical retention requirements may prevent immediate deletion. Keep bystanders and identifying details out of view. This is not a practice-approved notice for real patients.' else p.consent_notice end)
 from private.movement_pilot_grants g cross join private.movement_practice_policy p where g.patient_id=p_patient and p.id) end
$$;
alter table public.movement_video_submissions drop constraint movement_video_submissions_consent_version_check;
alter table public.movement_video_submissions add constraint movement_consent_version_valid check(length(consent_version) between 1 and 80);
alter table public.movement_video_submissions add column consent_notice_snapshot text not null default '',
 add column media_status text not null default 'pending' check(media_status in ('pending','checking','clean','rejected')),
 add column media_code text;
alter table public.movement_video_submissions drop constraint movement_video_submissions_state_check;
alter table public.movement_video_submissions add constraint movement_video_state_valid check(state in ('uploading','processing','rejected','awaiting_review','reviewed','feedback_sent','additional_video_requested'));
-- Existing pilot clips are not grandfathered into a verified state.
insert into private.movement_media_jobs(submission_id) select id from public.movement_video_submissions where state<>'uploading';
create function private.capture_movement_consent_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare cfg jsonb;
begin
 cfg=private.movement_video_config(new.patient_id);
 if auth.uid() is null or not coalesce((cfg->>'enabled')::boolean,false) or new.consent_version is distinct from cfg->>'consent_version' then raise exception 'Current consent and authorized recipient required';end if;
 new.consent_notice_snapshot=cfg->>'notice';new.consented_at=now();return new;
end $$;
revoke all on function private.capture_movement_consent_notice() from public,anon,authenticated;
create trigger movement_notice_snapshot before insert on public.movement_video_submissions for each row execute function private.capture_movement_consent_notice();
create or replace function private.submit_movement_video(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or s.patient_user_id is distinct from auth.uid() or not private.movement_can_read(p_id) or s.retention_state<>'preserved' then raise exception 'Access denied';end if;
 if s.state<>'uploading' then return;end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='patient-movement-private' and o.name=s.object_path and (o.metadata->>'size')::bigint=s.byte_size and o.metadata->>'mimetype'=s.mime_type) then raise exception 'Upload verification failed';end if;
 update public.movement_video_submissions set state='processing',submitted_at=now() where id=p_id;
 insert into private.movement_media_jobs(submission_id) values(p_id) on conflict do nothing;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'submitted_for_file_check');
end $$;
alter policy movement_private_download on storage.objects using (
 bucket_id='patient-movement-private' and storage.allow_any_operation(array['object.get_authenticated','object.get_authenticated_info'])
 and exists(select 1 from public.movement_video_submissions s where s.object_path=name and s.state<>'uploading' and s.retention_state='preserved' and s.media_status='clean')
);
-- Only the submitting patient can retrieve their own raw bytes during the server's scan lease.
-- The clinician never receives a quarantine object, and signing/listing remain denied.
create function private.movement_scan_lease_active(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.movement_media_jobs where submission_id=p_id and status='checking' and lease_until>now())
$$;
revoke all on function private.movement_scan_lease_active(uuid) from public,anon;
grant execute on function private.movement_scan_lease_active(uuid) to authenticated;
create policy movement_patient_scan_source on storage.objects for select to authenticated using (
 bucket_id='patient-movement-private' and storage.allow_any_operation(array['object.get_authenticated','object.get_authenticated_info'])
 and exists(select 1 from public.movement_video_submissions s where s.object_path=name and s.patient_user_id=(select auth.uid()) and s.media_status='checking' and s.retention_state='preserved' and private.movement_scan_lease_active(s.id))
);
create function private.claim_movement_media(p_id uuid,p_secret text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;j private.movement_media_jobs;token uuid;
begin
 if auth.uid() is null or not exists(select 1 from private.movement_worker_credentials where secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Worker access denied';end if;
 select * into s from public.movement_video_submissions where id=p_id for update;
 if s.patient_user_id is distinct from auth.uid() or not private.movement_can_read(p_id) or s.retention_state<>'preserved' or s.state='uploading' then raise exception 'Patient source unavailable';end if;
 select * into j from private.movement_media_jobs where submission_id=p_id for update;
 if j.submission_id is null then raise exception 'No media job';end if;
 if j.status in ('clean','rejected') then return jsonb_build_object('status',j.status);end if;
 if not exists(select 1 from private.movement_worker_credentials where snapshot_id is not null and snapshot_expires_at>now()) then return jsonb_build_object('status','unavailable');end if;
 if j.lease_until>now() then return jsonb_build_object('status','busy');end if;
 if j.attempts>=3 then update public.movement_video_submissions set state='rejected',media_status='rejected',media_code='CHECK_UNAVAILABLE' where id=p_id;return jsonb_build_object('status','rejected');end if;
 token=gen_random_uuid();update private.movement_media_jobs set status='checking',lease=token,lease_until=now()+interval '4 minutes',attempts=attempts+1 where submission_id=p_id;
 update public.movement_video_submissions set media_status='checking' where id=p_id;
 return jsonb_build_object('status','claimed','lease',token,'path',s.object_path,'bytes',s.byte_size,'mime',s.mime_type,'snapshot',(select snapshot_id from private.movement_worker_credentials),'max_seconds',(select max_seconds from private.movement_pilot_grants where patient_id=s.patient_id));
end $$;
create function public.claim_movement_media(p_id uuid,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select private.claim_movement_media(p_id,p_secret)$$;
create function private.finish_movement_media(p_id uuid,p_secret text,p_lease uuid,p_result jsonb) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;j private.movement_media_jobs;code text;clean boolean;
begin
 if auth.uid() is null or not exists(select 1 from private.movement_worker_credentials where secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Worker access denied';end if;
 select * into s from public.movement_video_submissions where id=p_id for update;
 select * into j from private.movement_media_jobs where submission_id=p_id for update;
 if s.patient_user_id is distinct from auth.uid() or not private.movement_can_read(p_id) or s.retention_state<>'preserved' or p_lease is null or j.status is distinct from 'checking' or j.lease is distinct from p_lease or j.lease_until is null or j.lease_until<now() then raise exception 'Scan lease unavailable';end if;
 code=p_result->>'code';if code is null or code not in ('CLEAN','MALWARE','INVALID_MEDIA','LIMIT_EXCEEDED','CHECK_UNAVAILABLE') then raise exception 'Invalid scan result';end if;
 clean=code='CLEAN';
 if clean and (not(p_result ?& array['bytes','mime','duration','signature_updated_at','sha256','snapshot']) or (p_result->>'bytes') is null or (p_result->>'mime') is null or (p_result->>'duration') is null or (p_result->>'signature_updated_at') is null or (p_result->>'sha256') is null or (p_result->>'snapshot') is null or (p_result->>'bytes')::bigint is distinct from s.byte_size or p_result->>'mime' is distinct from s.mime_type or (p_result->>'duration')::numeric<=0 or (p_result->>'duration')::numeric>(select max_seconds from private.movement_pilot_grants where patient_id=s.patient_id) or (p_result->>'signature_updated_at')::timestamptz<now()-interval '36 hours' or (p_result->>'signature_updated_at')::timestamptz>now()+interval '5 minutes' or p_result->>'sha256' !~ '^[a-f0-9]{64}$' or nullif(p_result->>'snapshot','') is null) then raise exception 'Unverified clean result';end if;
 if code='CHECK_UNAVAILABLE' then
  update private.movement_media_jobs set status='pending',lease=null,lease_until=null,result_code=code where submission_id=p_id;
  update public.movement_video_submissions set media_status='pending',media_code=code where id=p_id;
 else
  update private.movement_media_jobs set status=case when clean then 'clean' else 'rejected' end,checked_at=now(),result_code=code,sha256=p_result->>'sha256',signature_updated_at=(p_result->>'signature_updated_at')::timestamptz,detected_duration=(p_result->>'duration')::numeric,detected_mime=p_result->>'mime',scanner_snapshot=p_result->>'snapshot',lease=null,lease_until=null where submission_id=p_id;
  update public.movement_video_submissions set media_status=case when clean then 'clean' else 'rejected' end,media_code=code,
   state=case when not clean then 'rejected' when state='processing' then 'awaiting_review' else state end,
   duration_seconds=case when clean then (p_result->>'duration')::numeric else duration_seconds end where id=p_id;
 end if;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event,detail) values(p_id,s.patient_id,auth.uid(),'file_check_completed',jsonb_build_object('code',code,'snapshot',p_result->>'snapshot'));
end $$;
create function public.finish_movement_media(p_id uuid,p_secret text,p_lease uuid,p_result jsonb) returns void language sql security invoker set search_path='' as $$select private.finish_movement_media(p_id,p_secret,p_lease,p_result)$$;
revoke all on function private.claim_movement_media(uuid,text),public.claim_movement_media(uuid,text),private.finish_movement_media(uuid,text,uuid,jsonb),public.finish_movement_media(uuid,text,uuid,jsonb) from public,anon;
grant execute on function private.claim_movement_media(uuid,text),public.claim_movement_media(uuid,text),private.finish_movement_media(uuid,text,uuid,jsonb),public.finish_movement_media(uuid,text,uuid,jsonb) to authenticated;

create or replace function private.begin_movement_video(p_id uuid,p_patient uuid,p_assignment uuid,p_mime text,p_bytes integer,p_duration numeric,p_question text,p_view text,p_consent text,p_session uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.patients; x public.home_program_exercises; h public.home_programs; ex public.exercises; g private.movement_pilot_grants; existing public.movement_video_submissions; ses public.patient_exercise_sessions; day jsonb; entry jsonb; dose jsonb;
begin
 if auth.uid() is null or not private.movement_enabled(p_patient) then raise exception 'Movement pilot unavailable'; end if;
 select * into p from public.patients where id=p_patient for update;
 if p.patient_profile_id is distinct from auth.uid() then raise exception 'Only the submitting patient may upload'; end if;
 select * into existing from public.movement_video_submissions where id=p_id;
 if existing.id is not null then
  if existing.patient_user_id<>auth.uid() or existing.patient_id<>p_patient or existing.program_exercise_id<>p_assignment or existing.clinician_id<>p.clinician_id or existing.mime_type<>p_mime or existing.byte_size<>p_bytes or existing.duration_seconds<>p_duration or existing.question<>trim(coalesce(p_question,'')) or existing.camera_view<>p_view or existing.consent_version<>p_consent or existing.retention_state<>'preserved' or (existing.prescription_snapshot->>'session_id')::uuid is distinct from p_session then raise exception 'Retry does not match reservation'; end if;
  return existing.id;
 end if;
 select * into g from private.movement_pilot_grants where patient_id=p_patient;
 if p_id is null or p_consent is distinct from (private.movement_video_config(p_patient)->>'consent_version') or p_bytes is null or p_bytes<1 or p_bytes>g.max_bytes or p_duration is null or p_duration<=0 or p_duration>g.max_seconds then raise exception 'Consent or media limits invalid'; end if;
 if (select count(*) from public.movement_video_submissions where patient_id=p_patient and created_at>now()-interval '1 day')>=10 then raise exception 'Daily submission limit reached'; end if;
 select * into x from public.home_program_exercises where id=p_assignment for share;
 select * into h from public.home_programs where id=x.home_program_id for share;
 if x.id is null or h.status is distinct from 'active' or not exists(select 1 from public.episodes e where e.id=h.episode_id and e.patient_id=p_patient and e.status='active') then raise exception 'Active assigned exercise required'; end if;
 select * into ex from public.exercises where id=x.exercise_id;
 dose=to_jsonb(x)->'prescription';
 if p_session is not null then
  select * into ses from public.patient_exercise_sessions where id=p_session and patient_id=p_patient and home_program_id=h.id and p_assignment=any(selected_ids) for share;
  if ses.id is null or ses.state<>'active' or ses.program_version<>h.updated_at then raise exception 'Current patient exercise session required'; end if;
  day=private.progression_day(ses);
  if day is not null then
   select value into entry from jsonb_array_elements(day->'exercises') where value->>'assignmentId'=p_assignment::text;
   if entry is null then raise exception 'Exercise is not in the approved day'; end if;
   dose=coalesce(day->'overrides'->p_assignment::text,entry->'prescription');
  end if;
 elsif h.progression_plan is not null then raise exception 'Choose the current approved day before submitting';
 end if;
 insert into public.movement_video_submissions(id,patient_id,patient_user_id,clinician_id,program_exercise_id,exercise_id,object_path,mime_type,byte_size,duration_seconds,prescription_snapshot,question,camera_view,consent_version)
 values(p_id,p_patient,auth.uid(),p.clinician_id,x.id,x.exercise_id,p_id::text||'/source',p_mime,p_bytes,p_duration,
 jsonb_build_object('exercise_name',ex.name,'assignment',to_jsonb(x),'prescription',dose,'session_id',p_session,'progression_revision_id',h.progression_revision_id,'day_template_id',ses.day_template_id,'scheduled_date',ses.scheduled_date,'timezone',ses.timezone,'approved_day_cues',entry->>'notes','program_version',h.updated_at,'progression_plan',to_jsonb(h)->'progression_plan','snapshot_at',now()),trim(coalesce(p_question,'')),p_view,p_consent);
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,p_patient,auth.uid(),'upload_reserved');
 return p_id;
end $$;

create or replace function private.review_movement_video(p_id uuid,p_request uuid,p_action text,p_observations text,p_feedback text) returns void language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions; prior private.movement_review_events; mid uuid;
begin
 select * into s from public.movement_video_submissions where id=p_id for update;
 if auth.uid() is null or not exists(select 1 from public.patients p where p.id=s.patient_id and p.clinician_id=auth.uid()) or not private.movement_can_read(p_id) or s.state in ('uploading','processing','rejected') or s.media_status<>'clean' or s.retention_state<>'preserved' then raise exception 'Treating clinician access required'; end if;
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

create or replace function private.authorize_movement_playback(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.movement_video_submissions;
begin
 if auth.uid() is null or not private.movement_can_read(p_id) then raise exception 'Access denied'; end if;
 select * into s from public.movement_video_submissions where id=p_id;
 if s.state in ('uploading','processing','rejected') or s.media_status<>'clean' or s.retention_state<>'preserved' then raise exception 'Playback unavailable'; end if;
 insert into private.movement_access_audit(submission_id,patient_id,actor_id,event) values(p_id,s.patient_id,auth.uid(),'playback_authorized');
 return true;
end $$;

create schema movement_machine;
grant usage on schema movement_machine to anon,authenticated;
create function movement_machine.register_scanner(p_secret text,p_snapshot text,p_built_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.movement_worker_credentials where secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Machine access denied';end if;
 if p_snapshot is null or p_snapshot !~ '^snap[a-zA-Z0-9_-]{10,100}$' or p_built_at is null or p_built_at<now()-interval '5 minutes' or p_built_at>now()+interval '1 minute' then raise exception 'Fresh scanner snapshot required';end if;
 update private.movement_worker_credentials set snapshot_id=p_snapshot,snapshot_built_at=p_built_at,snapshot_expires_at=p_built_at+interval '30 hours';
 insert into private.movement_access_audit(event,detail) values('scanner_refreshed',jsonb_build_object('snapshot',p_snapshot,'built_at',p_built_at));
end $$;
create function public.register_movement_scanner(p_secret text,p_snapshot text,p_built_at timestamptz) returns void language sql security invoker set search_path='' as $$select movement_machine.register_scanner(p_secret,p_snapshot,p_built_at)$$;
revoke all on function movement_machine.register_scanner(text,text,timestamptz),public.register_movement_scanner(text,text,timestamptz) from public;
grant execute on function movement_machine.register_scanner(text,text,timestamptz),public.register_movement_scanner(text,text,timestamptz) to anon,authenticated;
create or replace function private.authorize_movement_handoff(p_submission uuid,p_recipient uuid,p_reason text) returns void language plpgsql security invoker set search_path='' as $$
declare s public.movement_video_submissions;
begin
 if nullif(trim(p_reason),'') is null then raise exception 'Document the approved treatment handoff'; end if;
 select * into s from public.movement_video_submissions where id=p_submission for update;
 if s.id is null or not exists(select 1 from public.patients p join auth.users u on u.id=p.clinician_id join private.movement_pilot_grants g on g.patient_id=p.id
 where p.id=s.patient_id and p.clinician_id=p_recipient and p.status='active' and u.email_confirmed_at is not null and g.clinician_id=p_recipient and g.enabled and g.expires_at>now() and (g.synthetic_only or (private.movement_clinical_ready() and exists(select 1 from private.movement_consent_authorizations a where a.patient_id=p.id and a.consenting_user_id=p.patient_profile_id and a.expires_at>now())))) then raise exception 'Verified active receiving clinician and operator pilot grant required'; end if;
 insert into private.movement_handoff_grants(submission_id,clinician_id,reason) values(p_submission,p_recipient,trim(p_reason))
 on conflict(submission_id,clinician_id) do update set reason=excluded.reason,authorized_at=now();
end $$;

commit;
