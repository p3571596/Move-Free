// Explicitly opt in; synthetic branch only. Credentials come from local test env.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServerClient} from '@supabase/ssr';
const url=process.env.MOVEMENT_TEST_URL, key=process.env.MOVEMENT_TEST_KEY, password=process.env.MOVEMENT_TEST_PASSWORD;
if(!url?.includes('hkzmzbxkgdenxvxrcwiw')||!key||!password)throw new Error('Isolated synthetic branch test configuration required');
const base=process.env.MOVEMENT_TEST_BASE;if(!base?.startsWith('https://move-free-'))throw new Error('Isolated preview URL required');
const cookies={};
const id=n=>`b7100000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const clients={};for(const n of [1,2,3,4,5]){const jar=new Map();const db=createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:items=>items.forEach(x=>jar.set(x.name,x.value))}});cookies[n]=jar;const r=await db.auth.signInWithPassword({email:`movement-synthetic-${n}@example.invalid`,password});assert.ifError(r.error);clients[n]=db;}
const patient=clients[2],clinician=clients[1],submission=crypto.randomUUID(),bytes=fs.readFileSync(process.env.MOVEMENT_TEST_VIDEO??'work/synthetic-movement.webm');
const args={p_id:submission,p_patient:id(10),p_assignment:id(13),p_mime:'video/webm',p_bytes:bytes.length,p_duration:2,p_question:'Synthetic live framing question',p_view:'side',p_consent:'movement-synthetic-v1'};
assert.ifError((await patient.rpc('begin_movement_video',args)).error);
assert.ifError((await patient.storage.from('patient-movement-private').upload(`${submission}/source`,bytes,{contentType:'video/webm'})).error);
assert.ifError((await patient.rpc('submit_movement_video',{p_id:submission})).error);
const cookie=[...cookies[2]].map(([n,v])=>`${n}=${v}`).join('; ');
for(const db of [patient,clinician])assert((await db.storage.from('patient-movement-private').download(`${submission}/source`)).error,'quarantine must block playback');
assert((await clinician.rpc('review_movement_video',{p_id:submission,p_request:crypto.randomUUID(),p_action:'reviewed',p_observations:'',p_feedback:''})).error);
assert.equal((await fetch(`${base}/api/movement-video/scan`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:submission})})).status,401);
const scanned=await fetch(`${base}/api/movement-video/scan`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({id:submission})});assert.equal(scanned.status,200);assert.equal((await scanned.json()).status,'clean');

for(const db of [patient,clinician]){assert.equal((await db.from('movement_video_submissions').select('*').eq('id',submission)).data?.length,1);assert.ifError((await db.storage.from('patient-movement-private').download(`${submission}/source`)).error);assert((await db.storage.from('patient-movement-private').createSignedUrl(`${submission}/source`,60)).error,'signed URLs forbidden');}
for(const n of [3,4,5]){const db=clients[n];assert.equal((await db.from('movement_video_submissions').select('*').eq('id',submission)).data?.length,0);assert((await db.storage.from('patient-movement-private').download(`${submission}/source`)).error);assert((await db.rpc('authorize_movement_playback',{p_id:submission})).error);}
const req=crypto.randomUUID(),review={p_id:submission,p_request:req,p_action:'feedback_sent',p_observations:'Private live observation',p_feedback:'Synthetic feedback from your therapist'};
assert.ifError((await clinician.rpc('review_movement_video',review)).error);assert.ifError((await clinician.rpc('review_movement_video',review)).error);
assert.equal((await patient.from('movement_video_reviews').select('*').eq('submission_id',submission)).data?.length,0);
assert.equal((await patient.from('care_messages').select('*').eq('movement_submission_id',submission)).data?.length,1);
fs.mkdirSync('work',{recursive:true});fs.writeFileSync('work/movement-live-result.json',JSON.stringify({submission,patient:id(10),status:'PASS',bytes:bytes.length},null,2));console.log('PASS: live password auth, real Storage upload/download, RLS unrelated clinician/admin denial, no signed URLs, explicit idempotent feedback in care_messages and notes hidden from patient');

for(const [name,payload] of [['malware',Buffer.from(String.raw`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`)],['invalid',Buffer.alloc(128,42)],['duration',fs.readFileSync('work/synthetic-over-limit.webm')]]){
 const bad=crypto.randomUUID();assert.ifError((await patient.rpc('begin_movement_video',{...args,p_id:bad,p_bytes:payload.length})).error);
 assert.ifError((await patient.storage.from('patient-movement-private').upload(`${bad}/source`,payload,{contentType:'video/webm'})).error);
 assert.ifError((await patient.rpc('submit_movement_video',{p_id:bad})).error);
 const checked=await fetch(`${base}/api/movement-video/scan`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({id:bad})});assert.equal(checked.status,200);assert.equal((await checked.json()).status,'rejected',name);
 assert((await clinician.storage.from('patient-movement-private').download(`${bad}/source`)).error);
 const row=await patient.from('movement_video_submissions').select('media_status,media_code').eq('id',bad).single();assert.equal(row.data?.media_status,'rejected');assert.equal(row.data?.media_code,name==='malware'?'MALWARE':name==='duration'?'LIMIT_EXCEEDED':'INVALID_MEDIA');
}
console.log('PASS: hosted quarantine, no anonymous scan, isolated clean scan, ClamAV EICAR detection, forged-media and falsified-duration rejection.');
