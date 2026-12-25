"use client";
import {MovementReview} from "@/components/MovementReview";
import { formatPrescription, type Prescription } from "@/lib/prescription";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProgressionPlanSummary } from "@/components/ProgressionPlanSummary";
import { AppShell } from "@/components/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { AssignedExerciseVideo } from "@/components/AssignedExerciseVideo";
import { PatientCaseHeader } from "@/components/PatientCaseHeader";
import { CaseLifecycle } from "@/components/CaseLifecycle";
import { RecommendationEditor } from "@/components/RecommendationEditor";
import { PilotTrendCharts } from "@/components/PilotTrendCharts";
import { ProgressBars } from "@/components/ProgressBars";
import {formatExercisePrescription, describePrescriptionChange} from "@/lib/prescription";
import { loadPatientWorkspace } from "@/lib/data";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { mapClinicalInputs, evaluateAutomaticReview } from "@/lib/automatic-clinical-review";
import type { PatientWorkspace, CareMessage } from "@/lib/types";

export function PatientWorkspaceClient({patientId,section:initialSection='summary'}:{patientId:string;section?:'summary'|'progress'|'logs'|'program'}) {
 const [section,setSection]=useState(initialSection);
 const [logVisited,setLogVisited]=useState(initialSection==='logs');
 useEffect(()=>{const sync=()=>{const tail=location.pathname.split('/').pop();setSection(tail==='progress'||tail==='logs'||tail==='program'?tail:'summary');};window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);},[]);
 const [workspace,setWorkspace]=useState<PatientWorkspace|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const params=useSearchParams();
 useEffect(()=>{let live=true;loadPatientWorkspace(createSupabaseBrowserClient(),patientId).then(w=>{if(live){setWorkspace(w);setError(w.patient?'':'Patient not found for the current clinician.');}}).catch(()=>{if(live)setError('Patient workspace could not be loaded.');});return()=>{live=false;};},[patientId,revision]);
 const safety=workspace?evaluateAutomaticReview(mapClinicalInputs(workspace)):null;
 const discharged=workspace?.patient?.status==='discharged'||workspace?.episode?.status==='discharged';
 return <AppShell><RequireAuth>
  {error?<p className="panel" role="alert">{error}</p>:!workspace?<p>Loading patient workspace…</p>:workspace.patient?<>
   <PatientCaseHeader workspace={workspace} section={section} onNavigate={(next,path)=>{setSection(next as typeof section);if(next==="logs")setLogVisited(true);window.history.pushState(null,"",path);requestAnimationFrame(()=>document.getElementById("workspace-heading")?.focus());}}/>
   {safety?.ruleId==="v0.1.safety"?<div className="workspace-safety" role="alert"><strong>Safety concern: {safety.recommendation}</strong><p>{safety.reasons.join(" ")}</p><p>{safety.flags.join(" ")}</p></div>:null}
   <h2 id="workspace-heading" tabIndex={-1} className="workspace-title">{{summary:"Clinical summary",progress:"Functional progress",logs:"Patient activity",program:"Active program"}[section]}</h2>
   <div className="workspace-content" aria-label={`${section} content`}>
   {params.get('programSaved')==='1'?<p role="status" className="success-banner">Program saved.</p>:null}
   {discharged?<p className="case-notice">Discharged case. Clinical history remains available. Reactivate the same case before changing treatment.</p>:null}
   <div hidden={section!=="summary"}>{workspace.followupStates?.filter(f=>f.home_program_id===workspace.program?.id && f.state!=='INACTIVE' && f.state!=='RESPONSE_AVAILABLE').map(f=><section className="panel" key={f.home_program_id}><strong>{f.state==='NEEDS_CHECK_IN'?'Waiting for a short patient check-in':'Needs attention'}</strong><p>{f.reason}</p></section>)}<CaseLifecycle key={revision} workspace={workspace} onChanged={()=>setRevision(r=>r+1)}/>{discharged?<section className="panel"><h3>Last clinical decision</h3><p>{workspace.decision?.rationale??'No clinical review recorded.'}</p><p>Use Progress, Patient Log, and Program to inspect the preserved record.</p></section>:<RecommendationEditor key={`${patientId}-${revision}`} workspace={workspace}/>}</div>
   {section==='progress'?<div className="form"><section className="panel"><p className="eyebrow">Evaluation to current</p><h3>Goal and function progress</h3>{workspace.goals.length?workspace.goals.map(g=><article className="goal-trend" key={g.id}><strong>{g.title??'Goal'}</strong><p>{g.baseline_value??'Baseline not recorded'} → {g.current_value??'Current not recorded'} {g.unit??''}</p><small>Target: {g.target_value??'Not recorded'} · {g.status??'Status not recorded'}</small></article>):<p>No goals recorded.</p>}<h4>Reported symptom trend</h4><SymptomTrend workspace={workspace}/></section><details className="panel"><summary>Patient feedback and clinical measures</summary><PilotTrendCharts checkins={workspace.checkins} logs={workspace.adherenceLogs}/><ProgressBars metrics={workspace.progressMetrics}/></details></div>:null}

   {logVisited||section==='logs'?<div hidden={section!=='logs'}><MovementReview patientId={patientId}/><PatientLog workspace={workspace}/></div>:null}
   {section==='program'?<section className="panel"><div className="section-header"><div><p className="eyebrow">Prescription</p><h3>{workspace.program?.name??workspace.program?.title??'No program assigned'}</h3><p>{workspace.program?.status??''}</p></div>{!discharged?<Link className="button" href={`/program-builder/${patientId}`}>{workspace.program?'Modify Program':'Build Program'}</Link>:null}</div>{workspace.program?.patient_explanation?<p>{workspace.program.patient_explanation}</p>:null}<ProgressionPlanSummary workspace={workspace} review/>{workspace.program?.progression_plan?<p className="muted">Base assignments below. The approved day doses above govern the active Progression Plan.</p>:null}<ul className="list">{workspace.programExercises.map(e=><li className="list-item" key={e.id}><strong>{e.exercise?.name??'Exercise'}</strong><p>{formatExercisePrescription(e)}</p><ExerciseDetails item={e}/></li>)}</ul></section>:null}
   </div>
  </>:null}
 </RequireAuth></AppShell>;
}
export function PatientLog({workspace}:{workspace:PatientWorkspace}) {
 const [filter,setFilter]=useState('all'),[messages,setMessages]=useState<CareMessage[]>([]),[messageError,setMessageError]=useState('');
 useEffect(()=>{let live=true;createSupabaseBrowserClient().from('care_messages').select('*').eq('patient_id',workspace.patient!.id).order('created_at',{ascending:false}).limit(100).then(({data,error})=>{if(live){setMessages(data??[]);setMessageError(error?'Messages could not be loaded.':'');}});return()=>{live=false;};},[workspace.patient]);
 const entries=[
  ...(workspace.followups??[]).flatMap(f=>[{id:`fq-${f.id}`,kind:'followups',date:f.created_at,title:`Automatic ${f.kind==='inactivity'?'3-day':'response'} check-in · ${f.status}`,body:f.questions.map(q=>({barrier:'Would anything help you get back to your program?',symptoms:'How are your symptoms?',function:'How is your daily activity?'}[q]??q)).join(' · ')},...(f.answered_at?[{id:`fa-${f.id}`,kind:'followups',date:f.answered_at,title:'Patient check-in response',body:Object.entries(f.answers??{}).map(([k,v])=>`${k}: ${v.replaceAll('_',' ')}`).join(' · ')}]:[])]),
  ...workspace.checkins.map(c=>({id:`c-${c.id}`,kind:'symptoms',date:c.created_at??c.checkin_date??'',title:`Symptoms ${c.symptom_direction??'not reported'} · Pain ${c.pain_score??'not reported'}`,body:[c.activity_context,c.patient_comment??c.notes].filter(Boolean).join(' · ')})),
  ...workspace.adherenceLogs.map(l=>({id:`l-${l.id}`,kind:'exercise',date:l.performed_at??l.created_at??'',title:`${workspace.programExercises.find(e=>e.id===l.home_program_exercise_id)?.exercise?.name??'Previously assigned exercise'} · ${l.activity_source==='individual_confirmation'?'Activity recorded':l.activity_source==='explicit_nonperformance'?'Patient reports not performed':l.completion_status??(l.completed?'completed':'Status not recorded')}`,body:[l.prescription_snapshot&&typeof l.prescription_snapshot==='object'&&!Array.isArray(l.prescription_snapshot)&&'prescription' in l.prescription_snapshot&&l.prescription_snapshot.prescription?`Prescribed at report: ${formatPrescription(l.prescription_snapshot.prescription as unknown as Prescription)}`:null,l.actual_reps_by_set?.length?`Reported reps by set: ${l.actual_reps_by_set.join(', ')}`:null,l.scheduled_date?`Suggested date: ${l.scheduled_date}; recorded on ${new Date(l.performed_at??l.created_at??'').toLocaleDateString()}`:null,l.actual_dose?`Actual values reported: ${formatPrescription(l.actual_dose)}`:null,l.activity_source==='individual_confirmation'?'Patient-confirmed activity; full prescribed dose not established':null,l.difficulty_reason,l.difficulty_explanation?`Patient explanation: ${l.difficulty_explanation}`:null,l.completion_reason,l.symptom_response?`Symptom increase: ${l.symptom_response}`:null,l.symptom_recovery?`Recovery: ${l.symptom_recovery}`:null,l.difficulty?`Difficulty: ${l.difficulty.replaceAll('_',' ')}`:null,l.pain_during!=null?`Pain during: ${l.pain_during}/10`:null,l.notes].filter(Boolean).join(' · ')})),
  ...(workspace.prescriptionChanges??[]).filter(c=>c.entity==='home_program_exercises').map(c=>({id:`p-${c.id}`,kind:'prescriptions',date:c.created_at,title:'Clinician prescription change',body:describePrescriptionChange(c)})),
  ...workspace.progressMetrics.map(m=>({id:`m-${m.id}`,kind:'function',date:m.measured_at??m.recorded_at??'',title:m.metric_name??'Function measure',body:`${m.value??m.metric_value??m.metric_text_value??'Not recorded'} ${m.unit??''}`})),
  ...messages.map(m=>({id:`msg-${m.id}`,kind:'messages',date:m.created_at,title:m.kind.replaceAll('_',' '),body:m.body})),
 ].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
 return <section className="panel"><div className="section-header"><h3>Patient Log</h3><div className="field"><label htmlFor="log-filter">Show</label><select id="log-filter" value={filter} onChange={e=>setFilter(e.target.value)}>{[['all','All entries'],['followups','Automatic check-ins'],['exercise','Exercise activity'],['symptoms','Symptoms and comments'],['function','Function'],['messages','Messages'],['prescriptions','Prescription changes']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div></div><p className="muted">Latest available records, newest first. Messages belong to the patient across their care history.</p>{messageError?<p role="alert">{messageError}</p>:null}<ul className="list">{entries.map(e=><li className="list-item" key={e.id} hidden={filter!=="all"&&e.kind!==filter}><small>{e.date?new Date(e.date).toLocaleString():'Date not recorded'}</small>{<details><summary>{e.title}</summary><p>{e.body||"No additional details recorded."}</p></details>}</li>)}</ul>{!entries.some(e=>filter==='all'||e.kind===filter)?<p>No entries in this filter.</p>:null}</section>;
}

function ExerciseDetails({item}:{item:PatientWorkspace["programExercises"][number]}) {
 const [opened,setOpened]=useState(false);
 return <details onToggle={e=>{if(e.currentTarget.open)setOpened(true);}}><summary>Cues and demonstration</summary>{opened?<AssignedExerciseVideo item={item}/>:null}</details>;
}

function SymptomTrend({workspace}:{workspace:PatientWorkspace}) {
 const reports=workspace.checkins.filter(c=>c.pain_score!=null).toSorted((a,b)=>Date.parse(a.checkin_date??a.created_at??'')-Date.parse(b.checkin_date??b.created_at??''));
 const first=reports[0],last=reports.at(-1);
 if(!first||!last)return <p>No numerical symptom trend recorded. Missing reports remain unknown.</p>;
 return <p>{reports.length>1?`${first.pain_score}/10 (${first.checkin_date??first.created_at?.slice(0,10)??'Date unknown'}) → `:''}{last.pain_score}/10 ({last.checkin_date??last.created_at?.slice(0,10)??'Date unknown'}) · {reports.length} patient reports. Symptoms do not establish functional recovery.</p>;
}
