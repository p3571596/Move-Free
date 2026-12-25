begin;
drop function public.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text);
drop function private.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text);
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
 if p_id is null or p_consent is distinct from 'movement-synthetic-v1' or p_bytes is null or p_bytes<1 or p_bytes>g.max_bytes or p_duration is null or p_duration<=0 or p_duration>g.max_seconds then raise exception 'Consent or media limits invalid'; end if;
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
create or replace function public.begin_movement_video(p_id uuid,p_patient uuid,p_assignment uuid,p_mime text,p_bytes integer,p_duration numeric,p_question text,p_view text,p_consent text,p_session uuid default null) returns uuid language sql security invoker set search_path='' as $$select private.begin_movement_video(p_id,p_patient,p_assignment,p_mime,p_bytes,p_duration,p_question,p_view,p_consent,p_session)$$;

revoke all on function private.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text,uuid),public.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text,uuid) from public,anon;
grant execute on function private.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text,uuid),public.begin_movement_video(uuid,uuid,uuid,text,integer,numeric,text,text,text,uuid) to authenticated;
commit;
