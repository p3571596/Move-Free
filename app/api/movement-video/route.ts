import {createSupabaseServerClient} from '@/lib/supabase-server';
import {MOVEMENT_BUCKET} from '@/lib/movement-video';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"};
export async function GET(request:Request){
 const params=new URL(request.url).searchParams,id=params.get('id'),until=Number(params.get('until'));
 if(!id||!/^[0-9a-f-]{36}$/i.test(id)||!Number.isFinite(until)||until<Date.now()||until>Date.now()+61000)return new Response('Playback session expired.',{status:410,headers});
 try{
  const db=await createSupabaseServerClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return new Response('Sign in required.',{status:401,headers});
  // The RPC rechecks the exact current treating relationship and records access.
  const access=await db.rpc('authorize_movement_playback',{p_id:id});if(access.error||!access.data)return new Response('Video unavailable.',{status:404,headers});
  const {data:session}=await db.auth.getSession();if(!session.session)return new Response('Sign in required.',{status:401,headers});
  const upstreamHeaders:Record<string,string>={Authorization:`Bearer ${session.session.access_token}`,apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!};
  const range=request.headers.get('range');if(range){if(!/^bytes=\d*-\d*$/.test(range))return new Response(null,{status:416,headers});upstreamHeaders.Range=range;}
  // User JWT keeps storage RLS active; no service key or signed URL is used.
  const source=await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${MOVEMENT_BUCKET}/${id}/source`,{headers:upstreamHeaders,cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!source.ok)return new Response('Video unavailable.',{status:source.status===416?416:404,headers});
  const outgoing=new Headers(headers);for(const name of ['content-type','content-length','content-range','accept-ranges']){const value=source.headers.get(name);if(value)outgoing.set(name,value);}
  return new Response(source.body,{status:source.status,headers:outgoing});
 }catch{return new Response('Playback unavailable. Try again.',{status:503,headers});}
}
