import {createSupabaseServerClient} from '@/lib/supabase-server';
import {scanMovementMedia} from '@/lib/media-security/scanner';
import {MOVEMENT_BUCKET} from '@/lib/movement-video';
export const runtime='nodejs';
export const maxDuration=240;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request){
 try{
  const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return reply({error:'Access denied.'},403);
  if(Number(request.headers.get('content-length'))>200)return reply({error:'Invalid request.'},400);
  const reader=request.body?.getReader();if(!reader)return reply({error:'Invalid request.'},400);let bytes=0;const chunks:Uint8Array[]=[];while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>200){await reader.cancel();return reply({error:'Invalid request.'},400);}chunks.push(part.value);}const text=Buffer.concat(chunks).toString('utf8');
  const body=JSON.parse(text);if(!body||Object.keys(body).some(k=>k!=='id')||typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id))return reply({error:'Invalid request.'},400);
  const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return reply({error:'Sign in required.'},401);
  const {data:submission}=await db.from('movement_video_submissions').select('id,patient_user_id,retention_state').eq('id',body.id).maybeSingle();if(!submission||submission.patient_user_id!==user.id||submission.retention_state!=='preserved')return reply({error:'Video unavailable.'},404);
  const secret=process.env.MOVEMENT_MEDIA_WORKER_SECRET;
  if(!secret)return reply({error:'Video received. File checks are not configured yet; your therapist cannot open it until they finish.'},503);
  const {data,error:claimError}=await db.rpc('claim_movement_media',{p_id:body.id,p_secret:secret});
  if(claimError||!data)return reply({error:'File check unavailable. Retry later.'},409);
  const claim=data as {status:string;lease?:string;path?:string;bytes?:number;mime?:string;max_seconds?:number;snapshot?:string};
  if(claim.status==='unavailable')return reply({error:'File checks are temporarily unavailable. Retry later.'},503);
  if(claim.status!=='claimed')return reply({status:claim.status},claim.status==='busy'?202:200);
  let result:Awaited<ReturnType<typeof scanMovementMedia>>={code:'CHECK_UNAVAILABLE'};
  const source=await db.storage.from(MOVEMENT_BUCKET).download(claim.path!);
  if(source.data&&!source.error&&source.data.size===claim.bytes&&source.data.size<=26214400)result=await scanMovementMedia(Buffer.from(await source.data.arrayBuffer()),{bytes:claim.bytes!,mime:claim.mime!,maxSeconds:claim.max_seconds!},claim.snapshot!);
  const done=await db.rpc('finish_movement_media',{p_id:body.id,p_secret:secret,p_lease:claim.lease!,p_result:result});
  if(done.error)return reply({error:'File check could not be recorded. Retry later.'},503);
  return reply({status:result.code==='CLEAN'?'clean':result.code==='CHECK_UNAVAILABLE'?'pending':'rejected'},result.code==='CHECK_UNAVAILABLE'?503:200);
 }catch{return reply({error:'File check unavailable. Your recording remains private. Retry later.'},503);}
}
