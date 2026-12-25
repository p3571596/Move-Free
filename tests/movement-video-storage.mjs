import fs from 'node:fs';
import assert from 'node:assert/strict';
import {patientSessionFixture} from './helpers/patient-session-fixture.mjs';
export async function movementFixture(){
 const {db,id}=await patientSessionFixture();
 await db.exec(`alter table auth.users add column email_confirmed_at timestamptz default now();
 create schema storage;
 create function storage.allow_any_operation(expected text[]) returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true)=any(expected),false)$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261225145513_patient_movement_review.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261225151025_movement_session_prescription_snapshot.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261225151530_movement_audited_handoff.sql','utf8'));
 const as=async who=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id(who)]);await db.exec('set role authenticated');};
 return {db,id,as};
}
if(import.meta.url===new URL(process.argv[1],'file:').href){
const {db,id,as}=await movementFixture();
const reserve=(n=50,patch={})=>{const p={id:id(n),patient:id(10),assignment:id(13),mime:'video/webm',bytes:200,duration:10,question:'Synthetic framing question',view:'side',consent:'movement-synthetic-v1',session:null,...patch};return db.query('select begin_movement_video($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',Object.values(p));};
const object=(n=50,size=200)=>db.query("insert into storage.objects(bucket_id,name,metadata) values('patient-movement-private',$1,$2)",[id(n)+'/source',{size,mimetype:'video/webm'}]);
const submit=(n=50)=>db.query('select submit_movement_video($1)',[id(n)]);
const read=async table=>(await db.query('select * from '+table)).rows;
const review=(action='draft',request=70)=>db.query('select review_movement_video($1,$2,$3,$4,$5)',[id(50),id(request),action,'Private synthetic observation','Public synthetic guidance']);
await as(2);assert.equal((await db.query('select movement_video_config($1) as c',[id(10)])).rows[0].c.enabled,false);await assert.rejects(reserve());
await db.exec('reset role');await db.query("insert into private.movement_pilot_grants(patient_id,clinician_id,enabled,expires_at,reason) values($1,$2,true,now()+interval '1 day','Synthetic test only')",[id(10),id(1)]);
await db.query('insert into auth.users(id) values($1)',[id(5)]);
await db.query("insert into profiles(id,role,email) values($1,'patient','another-synthetic@example.invalid')",[id(5)]);
await db.query("insert into patients(id,clinician_id,patient_profile_id,status) values($1,$2,$3,'active')",[id(16),id(1),id(5)]);
await db.query("insert into private.movement_pilot_grants(patient_id,clinician_id,enabled,expires_at,reason) values($1,$2,true,now()+interval '1 day','Other designated synthetic patient')",[id(16),id(1)]);
await as(2);
assert.equal((await db.query('select movement_video_config($1) as c',[id(10)])).rows[0].c.enabled,true);
for(const patch of [{consent:'forged'},{bytes:26214401},{duration:31},{duration:0},{mime:'text/html'},{assignment:id(99)}])await assert.rejects(reserve(60,patch));
await db.query("insert into patient_exercise_sessions(id,patient_id,home_program_id,program_version,selection_mode,selected_ids) select $1,$2,id,updated_at,'full',$3 from home_programs where id=$4",[id(81),id(10),[id(13)],id(12)]);
await reserve(55,{session:id(81)});const snap=(await db.query('select prescription_snapshot from movement_video_submissions where id=$1',[id(55)])).rows[0].prescription_snapshot;assert.equal(snap.session_id,id(81));assert(snap.prescription.sets,'server captures the assigned numeric prescription');await assert.rejects(reserve(56,{session:id(99)}));
await reserve();await reserve();assert.equal((await read('movement_video_submissions')).filter(r=>r.id===id(50)).length,1,'idempotent reservation');await assert.rejects(reserve(50,{question:'Changed'}));
await assert.rejects(submit());await object(50,199);await assert.rejects(submit());
await db.exec('reset role');await db.query("update storage.objects set metadata=$1",[{size:200,mimetype:'video/webm'}]);await as(2);await submit();await submit();
await db.exec("select set_config('storage.operation','object.get_authenticated',false)");assert.equal((await read('storage.objects')).length,1);
for(const op of ['object.sign','object.list','object.get_signed','']){await db.query("select set_config('storage.operation',$1,false)",[op]);assert.equal((await read('storage.objects')).length,0,'no signing/list bypass');}
await assert.rejects(db.query("update movement_video_submissions set clinician_id=$1",[id(3)]));
await assert.rejects(db.query("insert into care_messages(id,patient_id,author_id,body,kind,movement_submission_id) values($1,$2,$3,'Forged link','patient_message',$4)",[id(80),id(10),id(2),id(50)]));
for(const user of [3,4,5]){await as(user);assert.equal((await read('movement_video_submissions')).length,0);await assert.rejects(reserve(61));await assert.rejects(review());await assert.rejects(db.query('select authorize_movement_playback($1)',[id(50)]));await db.exec("select set_config('storage.operation','object.get_authenticated',false)");assert.equal((await read('storage.objects')).length,0);}
await as(1);await assert.rejects(reserve(61));assert.equal((await read('movement_video_submissions')).length,2);await review();assert.equal((await read('care_messages')).length,0,'draft never publishes');await review('reviewed',71);assert.equal((await read('care_messages')).length,0,'review without feedback');await review('feedback_sent',72);await review('feedback_sent',72);assert.equal((await read('care_messages')).length,1,'idempotent feedback publication');
await as(2);assert.equal((await read('movement_video_reviews')).length,0,'private notes hidden');assert.equal((await read('care_messages'))[0].body,'Public synthetic guidance');await assert.rejects(review());
await db.exec('reset role');await db.query('update patients set clinician_id=$1 where id=$2',[id(3),id(10)]);
await as(1);assert.equal((await read('movement_video_submissions')).length,0);await assert.rejects(review());
await as(3);assert.equal((await read('movement_video_submissions')).length,0,'new clinician requires separately audited authorization; no inherited video access');
await assert.rejects(db.query('select private.authorize_movement_handoff($1,$2,$3)',[id(50),id(3),'Forged handoff']));
await db.exec('reset role');await db.query("update private.movement_pilot_grants set clinician_id=$1,reason='Approved synthetic treatment handoff' where patient_id=$2",[id(3),id(10)]);
await as(3);assert.equal((await read('movement_video_submissions')).length,0,'care-owner and pilot grants alone do not transfer historic video');
await db.exec('reset role');await db.query('select private.authorize_movement_handoff($1,$2,$3)',[id(50),id(3),'Approved synthetic record-specific transfer']);
await as(3);assert.equal((await read('movement_video_submissions')).length,1);assert.equal((await read('movement_video_reviews')).length,1,'explicit authorized handoff includes prior clinical documentation');await review('draft',73);
await as(1);assert.equal((await read('movement_video_submissions')).length,0,'former clinician denied after explicit handoff');
await db.exec('reset role');await db.query("update private.movement_pilot_grants set clinician_id=$1,reason='Restore synthetic fixture' where patient_id=$2",[id(1),id(10)]);

await db.exec('reset role');await db.query('update patients set clinician_id=$1 where id=$2',[id(1),id(10)]);
await as(2);await db.query('select request_movement_deletion($1)',[id(50)]);assert.equal((await read('movement_video_submissions')).find(r=>r.id===id(50)).retention_state,'deletion_requested');await db.exec("select set_config('storage.operation','object.get_authenticated',false)");assert.equal((await read('storage.objects')).length,0);await assert.rejects(db.query('select authorize_movement_playback($1)',[id(50)]));
await as(1);await assert.rejects(review());
await db.exec('reset role');assert.equal((await read('storage.objects')).length,1,'bytes preserved pending retention adjudication');assert((await read('private.movement_access_audit')).length>5);assert.equal((await read('exercise_adherence_logs')).length,1,'video never marks exercise done');
// Resolve the exact approved day dose, keeping the earlier submission snapshot unchanged.
await as(1);
const today=(await db.query("select current_date::text as d")).rows[0].d;
const plan={startDate:today,activeWeek:0,phases:[],weeks:[{name:'Week',recovery:false,notes:'',templateIds:['side'],overrides:{side:{[id(13)]:{reps:{value:6,unit:'reps'}}}}}],templates:[{id:'side',name:'Recovery view',notes:'',weekdays:[],scheduledOnly:false,minRestHours:0,exercises:[{assignmentId:id(13),prescription:{reps:{value:8,unit:'reps'}},notes:'Reviewed day cue',prerequisiteIds:[]}]}]};
const version=(await db.query('select updated_at from home_programs where id=$1',[id(12)])).rows[0].updated_at;
const revision=(await db.query('select save_progression_plan($1,$2,$3,true) as id',[id(12),version,plan])).rows[0].id;
await as(2);await assert.rejects(reserve(57));
await db.query("insert into patient_exercise_sessions(id,patient_id,home_program_id,program_version,selection_mode,selected_ids,progression_revision_id,day_template_id,scheduled_date,timezone) select $1,$2,id,updated_at,'sections',$3,$4,'side',$5,'UTC' from home_programs where id=$6",[id(82),id(10),[id(13)],revision,today,id(12)]);
await reserve(57,{session:id(82)});
const daySnapshot=(await db.query('select prescription_snapshot from movement_video_submissions where id=$1',[id(57)])).rows[0].prescription_snapshot;
assert.equal(daySnapshot.prescription.reps.value,6);assert.equal(daySnapshot.approved_day_cues,'Reviewed day cue');assert.equal(daySnapshot.progression_revision_id,revision);
assert.equal((await db.query('select prescription_snapshot from movement_video_submissions where id=$1',[id(55)])).rows[0].prescription_snapshot.prescription.reps.value,snap.prescription.reps.value,'old prescription snapshot never changes');
await db.exec('reset role');
await db.query('update private.movement_pilot_grants set expires_at=now()-interval \'1 minute\'');await as(2);await assert.rejects(reserve(61));
await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from movement_video_submissions'));await assert.rejects(db.query('select movement_video_config($1)',[id(10)]));
console.log('PASS: fail-closed synthetic flag, exact recipients, admin/outsider denial, consent/limits, immutable snapshots, upload verification, no signing/listing, idempotent submission/publication, private notes, review-only, care messages, handoff revocation, deletion hold, audit and Done independence.');
await db.close();
}
