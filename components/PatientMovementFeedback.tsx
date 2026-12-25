'use client';
import {useEffect,useRef,useState} from 'react';
import {createSupabaseBrowserClient} from '@/lib/supabase';
import {MOVEMENT_BUCKET,movementFileError,movementStatuses,type MovementConfig,type MovementVideo} from '@/lib/movement-video';
import {useMovementDeepLink} from './useMovementDeepLink';
import {MovementPlayback} from './MovementPlayback';

export function PatientMovementFeedback({patientId,assignmentId,sessionId}:{patientId:string;assignmentId?:string;sessionId?:string}){
 const [config,setConfig]=useState<MovementConfig|null>(null),[rows,setRows]=useState<MovementVideo[]>([]),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[duration,setDuration]=useState(0),[question,setQuestion]=useState(''),[view,setView]=useState('unknown'),[consent,setConsent]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[progress,setProgress]=useState<number|null>(null),[reserved,setReserved]=useState(false);
 useMovementDeepLink(rows.map(r=>r.id).join(','));
 const busy=useRef(false),requestId=useRef(''),record=useRef<HTMLInputElement>(null),upload=useRef<HTMLInputElement>(null);
 async function refresh(){const db=createSupabaseBrowserClient();let q=db.from('movement_video_submissions').select('*').eq('patient_id',patientId).order('created_at',{ascending:false}).limit(30);if(assignmentId)q=q.eq('program_exercise_id',assignmentId);const r=await q;if(r.error)throw new Error('Video history could not be refreshed.');setRows(r.data??[]);}
 useEffect(()=>{let live=true;const db=createSupabaseBrowserClient();db.rpc('movement_video_config',{p_patient:patientId}).then(r=>{if(live&&!r.error)setConfig(r.data as unknown as MovementConfig);});return()=>{live=false;};},[patientId]);
 useEffect(()=>{if(!config?.enabled)return;let live=true;const load=()=>{if(live&&document.visibilityState==='visible')void refresh().catch(()=>{if(live)setError('Video history could not be refreshed.');});};load();const t=setInterval(load,15000);window.addEventListener('focus',load);return()=>{live=false;clearInterval(t);window.removeEventListener('focus',load);};/* refresh reads these identifiers */
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[config?.enabled,patientId,assignmentId]);
 useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 function choose(next?:File){if(busy.current)return;setError('');setNotice('');setDuration(0);requestId.current='';setReserved(false);if(!next)return;const issue=movementFileError(next,config?.max_bytes);if(issue){setError(issue);return;}setFile(next);}
 async function send(){
  if(busy.current||!file||!assignmentId||!config||!consent||!duration)return;
  busy.current=true;setProgress(0);setError('');setNotice('');const db=createSupabaseBrowserClient();requestId.current||=crypto.randomUUID();const id=requestId.current;setReserved(true);
  try{
   const begun=await db.rpc('begin_movement_video',{p_id:id,p_patient:patientId,p_assignment:assignmentId,p_mime:file.type.split(';')[0],p_bytes:file.size,p_duration:duration,p_question:question.trim(),p_view:view,p_consent:config.consent_version,p_session:sessionId});if(begun.error)throw new Error('Submission is unavailable. Check consent, size, limits and your treating relationship.');
   const existing=await db.from('movement_video_submissions').select('state').eq('id',id).single();
   if(existing.error||!existing.data)throw new Error('Submission status could not be verified. Keep your file and retry.');
   if(existing.data.state==='uploading'){
    const session=await db.auth.getSession();if(!session.data.session)throw new Error('Please sign in again.');
    // RLS checks the reservation and patient identity. No public or signed upload URL.
    await new Promise<void>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('POST',`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${MOVEMENT_BUCKET}/${id}/source`);xhr.setRequestHeader('Authorization',`Bearer ${session.data.session!.access_token}`);xhr.setRequestHeader('apikey',process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);xhr.setRequestHeader('Content-Type',file.type.split(';')[0]);xhr.setRequestHeader('cache-control','no-store');xhr.upload.onprogress=e=>{if(e.lengthComputable)setProgress(Math.round(e.loaded/e.total*95));};xhr.timeout=180000;xhr.onerror=xhr.ontimeout=()=>reject(new Error('Upload interrupted. Keep your selected file and retry.'));xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300||xhr.status===409)resolve();else reject(new Error('Upload failed. Check your connection and retry.'));};xhr.send(file);});
    const finish=await db.rpc('submit_movement_video',{p_id:id});if(finish.error)throw new Error('Upload needs verification. Retry with the same file; a duplicate will not be sent.');
   }
   setNotice('Video received. Checking the file before therapist review.');setFile(null);setQuestion('');requestId.current='';setReserved(false);setProgress(100);await refresh();await checkFile(id);
  }catch(e){setError(e instanceof Error?e.message:'Submission failed. Retry with the same file.');}finally{busy.current=false;setProgress(null);}
 }
 async function checkFile(id:string){
  try{const response=await fetch('/api/movement-video/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});const result=await response.json();
   if(!response.ok)setError(result.error??'File checking is unavailable. Retry later.');else if(result.status==='clean'){setNotice('Video submitted. Awaiting review.');setError('');}else if(result.status==='rejected')setError('This recording could not be accepted. Choose another supported short video.');
   await refresh();
  }catch{setError('Your video was received, but the file check needs retrying. Your therapist cannot open it yet.');}
 }
 if(!config?.enabled)return null;
 return <section className="panel form movement-feedback" aria-label="Movement feedback">
  {assignmentId?<><h3>Want feedback on your movement?</h3><p>Record a short video of your exercise to share privately with your treating therapist.</p><p className="muted">{config.mode==='clinical'?`${config.practice_name??'Your clinic'} · up to `:'Synthetic test pilot · up to '}{config.max_seconds} seconds and {Math.floor(config.max_bytes/1024/1024)} MB. Keep your whole movement in view, use steady lighting and a stable camera, and avoid recording other people or identifying background details.</p>
  <input ref={record} hidden type="file" accept="video/*" capture="environment" onChange={e=>{choose(e.target.files?.[0]);e.target.value='';}}/><input ref={upload} hidden type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>{choose(e.target.files?.[0]);e.target.value='';}}/>
  <div className="button-row"><button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>record.current?.click()}>Record Video</button><button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>upload.current?.click()}>Upload Video</button></div><p className="muted">Your device may offer camera switching. You can also record with your camera app and upload the clip.</p>
  {file?<><video src={preview} controls playsInline preload="metadata" aria-label="Submission preview" style={{width:'100%',maxHeight:320,background:'#142c24'}} onLoadedMetadata={e=>{const n=e.currentTarget.duration;if(!Number.isFinite(n)||n<=0||n>config.max_seconds){setDuration(0);setError(`This video must have a readable duration up to ${config.max_seconds} seconds. Export a short MP4 if needed.`);}else{setDuration(n);setError('');}}} onError={()=>{setDuration(0);setError('This device cannot preview the file. Choose a supported short video.');}}/>
  <div className="button-row"><button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>record.current?.click()}>Retake</button><button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>upload.current?.click()}>Replace</button><button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>{setFile(null);requestId.current='';setReserved(false);setError('');}}>Cancel</button></div>
  <label className="field">Optional question<textarea maxLength={2000} value={question} disabled={progress!==null||reserved} onChange={e=>setQuestion(e.target.value)}/></label>
  <label className="field">Camera view<select value={view} disabled={progress!==null||reserved} onChange={e=>setView(e.target.value)}><option value="unknown">Not specified</option><option value="front">Front</option><option value="side">Side</option><option value="rear">Rear</option><option value="other">Other</option></select></label>
  <details open><summary>Privacy and consent · {config.consent_version}</summary><p>{config.notice}</p><p>Not for emergencies or urgent concerns. This service is not continuously monitored and does not guarantee a response time or a complete assessment from every recording. No video is sent to AI or used for model training.</p></details>
  <label><input type="checkbox" checked={consent} disabled={progress!==null} onChange={e=>setConsent(e.target.checked)}/> I have read this notice and agree to share this recording with my treating therapist.</label>
  <button type="button" className="button" disabled={progress!==null||!consent||!duration} onClick={()=>void send()}>{progress!==null?(file?'Uploading…':'Checking video…'):error&&reserved?'Retry submission':'Send to Therapist'}</button>{progress!==null?<label>Upload progress <progress max={100} value={progress}/>{progress}%</label>:null}</>:null}
  <p className="muted">Sending a video is optional. Use Done separately to record exercise activity.</p></>:<h3>Movement video conversations</h3>}
  {notice?<p role="status">{notice}</p>:null}{error?<p role="alert">{error}</p>:null}
  {rows.filter(r=>r.state!=='uploading').map(r=><details key={r.id} id={`movement-${r.id}`}><summary>{String((r.prescription_snapshot as Record<string,unknown>)?.exercise_name??'Assigned exercise')} · {movementStatuses[r.state]} · {new Date(r.submitted_at??r.created_at).toLocaleString()}</summary><p>{r.question||'No question included.'}</p>{r.media_status==='clean'?<MovementPlayback id={r.id}/>:<p>File checking must finish before this video can be opened.</p>}{r.state==='processing'&&r.media_status!=='clean'?<button type="button" className="secondary-button" disabled={progress!==null} onClick={()=>void checkFile(r.id)}>Retry video check</button>:null}{r.deletion_requested_at?<p>Deletion / consent withdrawal request recorded. Your clinic must assess record retention before deletion.</p>:<button type="button" className="secondary-button" onClick={async()=>{const result=await createSupabaseBrowserClient().rpc('request_movement_deletion',{p_id:r.id});if(result.error)setError('Request could not be saved. Try again.');else await refresh();}}>Request deletion / withdraw consent</button>}</details>)}
 </section>;
}
