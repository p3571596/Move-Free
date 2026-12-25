'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {createSupabaseBrowserClient} from '@/lib/supabase';
import {movementStatuses,type MovementVideo,type MovementReview as Review} from '@/lib/movement-video';
import {formatPrescription,type Prescription} from '@/lib/prescription';
import {useMovementDeepLink} from './useMovementDeepLink';
import {MovementPlayback} from './MovementPlayback';

export function MovementReview({patientId}:{patientId:string}){
 const [rows,setRows]=useState<MovementVideo[]>([]),[error,setError]=useState('');
 useMovementDeepLink(rows.map(r=>r.id).join(','));
 useEffect(()=>{let live=true;const load=async()=>{const result=await createSupabaseBrowserClient().from('movement_video_submissions').select('*').eq('patient_id',patientId).neq('state','uploading').order('created_at',{ascending:false}).limit(100);if(live){if(result.error)setError('Movement review could not be refreshed.');else{setRows(result.data??[]);setError('');}}};void load();const t=setInterval(()=>{if(document.visibilityState==='visible')void load();},15000);return()=>{live=false;clearInterval(t);};},[patientId]);
 return <section className="panel form" aria-label="Movement Review"><h3>Movement Review</h3>{error?<p role="alert">{error}</p>:null}{!rows.length?<p>No movement submissions available for your authorized pilot relationships.</p>:null}{rows.map(r=><ReviewEntry key={r.id} row={r}/>)}<p className="muted">Compare recordings chronologically. Camera angle, lighting, distance and speed can differ. No automated video assessment is performed.</p></section>;
}
function ReviewEntry({row}:{row:MovementVideo}){
 const [notes,setNotes]=useState(''),[feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[state,setState]=useState(row.state),[loaded,setLoaded]=useState(false);const locked=useRef(false),requestId=useRef('');
 const snapshot=row.prescription_snapshot as Record<string,unknown>|null;
 async function load(){if(loaded)return;const r=await createSupabaseBrowserClient().from('movement_video_reviews').select('*').eq('submission_id',row.id).maybeSingle();if(r.error){setError('Private draft could not be loaded. Reopen to retry.');return;}const review=r.data as Review|null;setNotes(review?.observations??'');setFeedback(review?.draft_feedback??'');setLoaded(true);}
 async function save(action:'draft'|'reviewed'|'feedback_sent'|'additional_video_requested'){
  if(locked.current||!loaded)return;locked.current=true;setBusy(true);setError('');setNotice('');requestId.current||=crypto.randomUUID();
  const r=await createSupabaseBrowserClient().rpc('review_movement_video',{p_id:row.id,p_request:requestId.current,p_action:action,p_observations:notes,p_feedback:feedback});
  if(r.error)setError('Review could not be saved. Check your treating access and retry. Draft text is retained.');else{setNotice(action==='draft'?'Private draft saved.':action==='reviewed'?'Marked reviewed. No feedback was sent.':'Feedback published to Messages.');if(action!=='draft')setState(action);requestId.current='';}
  locked.current=false;setBusy(false);
 }
 return <details id={`movement-${row.id}`} onToggle={e=>{if(e.currentTarget.open)void load();}}><summary>{String(snapshot?.exercise_name??'Assigned exercise')} · {movementStatuses[state]} · {new Date(row.submitted_at??row.created_at).toLocaleString()}</summary>
 <div className="form">{row.media_status==='clean'?<MovementPlayback id={row.id}/>:<p role="status">This recording is unavailable until its security and format checks pass.</p>}<p><strong>Patient question:</strong> {row.question||'No question included.'}</p><p>View: {row.camera_view} · Recording date: {row.recorded_at?new Date(row.recorded_at).toLocaleString():'Not known (device upload)'}</p><p><strong>Prescription at submission:</strong> {snapshot?.prescription?formatPrescription(snapshot.prescription as Prescription):'See preserved prescription record'}</p><details><summary>Preserved prescription version and cues</summary><p>Program saved: {typeof snapshot?.program_version==='string'?new Date(snapshot.program_version).toLocaleString():'Version time not available'}</p>{typeof snapshot?.scheduled_date==='string'?<p>Approved exercise day: {snapshot.scheduled_date}</p>:null}<p>Cues: {String(snapshot?.approved_day_cues??(snapshot?.assignment as Record<string,unknown>|undefined)?.notes??'Not recorded')}</p></details>
 <p className="muted">Submitted: {row.submitted_at?new Date(row.submitted_at).toLocaleString():'Not submitted'}{row.reviewed_at?` · Reviewed: ${new Date(row.reviewed_at).toLocaleString()} · Treating clinician review recorded`:''}</p>
 <label className="field">Private clinical observations<textarea disabled={busy||!loaded||row.media_status!=='clean'} maxLength={4000} value={notes} onChange={e=>{setNotes(e.target.value);requestId.current='';}}/></label>
 <label className="field">Patient-facing feedback<textarea disabled={busy||!loaded||row.media_status!=='clean'} maxLength={4000} value={feedback} onChange={e=>{setFeedback(e.target.value);requestId.current='';}}/></label>
 <p className="muted">Drafts are private until you explicitly send. Reference an existing approved cue only after checking the preserved prescription. Clinical observations do not automatically change the program or decision engine.</p>
 <div className="button-row"><button type="button" className="secondary-button" disabled={busy||!loaded||row.media_status!=='clean'} onClick={()=>void save('draft')}>Save private draft</button><button type="button" className="button" disabled={busy||!loaded||row.media_status!=='clean'||!feedback.trim()} onClick={()=>void save('feedback_sent')}>Send Feedback</button><button type="button" className="secondary-button" disabled={busy||!loaded||row.media_status!=='clean'} onClick={()=>void save('reviewed')}>Mark Reviewed</button><button type="button" className="secondary-button" disabled={busy||!loaded||row.media_status!=='clean'||!feedback.trim()} onClick={()=>void save('additional_video_requested')}>Request Another Video</button><button type="button" className="secondary-button" disabled={busy||!loaded||row.media_status!=='clean'} onClick={()=>{setFeedback('Unable to assess from this recording. Please contact the clinic for guidance on a different camera view.');requestId.current='';}}>Unable to assess from this recording</button></div>
 {error?<p role="alert">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}{row.deletion_requested_at?<p role="status">Consent withdrawal / deletion requested. Refer to the clinic retention process before further optional use.</p>:null}</div></details>;
}
export function MovementReviewQueue(){
 const [rows,setRows]=useState<MovementVideo[]>([]),[failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;const load=async()=>{const r=await createSupabaseBrowserClient().from('movement_video_submissions').select('*').eq('state','awaiting_review').eq('media_status','clean').order('submitted_at').limit(100);if(live){setFailed(!!r.error);if(!r.error)setRows(r.data??[]);}};void load();const t=setInterval(()=>{if(document.visibilityState==='visible')void load();},30000);return()=>{live=false;clearInterval(t);};},[]);
 if(failed)return <p role="status">Movement review queue is unavailable. Open Patient Log to check submissions.</p>;
 if(!rows.length)return null;
 return <section className="panel"><h3>Movement videos awaiting review</h3><ul className="list">{rows.map(r=><li key={r.id}><Link href={`/patients/${r.patient_id}/logs#movement-${r.id}`}>Movement video awaiting review — {String((r.prescription_snapshot as Record<string,unknown>)?.exercise_name??'Assigned exercise')}</Link></li>)}</ul></section>;
}
