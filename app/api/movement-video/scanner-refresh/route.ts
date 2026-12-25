import {timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {buildMovementScanner} from '@/lib/media-security/build-scanner';
import type {Database} from '@/lib/types';
export const runtime='nodejs';
export const maxDuration=300;
export async function GET(request:Request){
 const expected=process.env.CRON_SECRET,actual=request.headers.get('authorization');
 const authorized=expected&&actual&&Buffer.byteLength(actual)===Buffer.byteLength(`Bearer ${expected}`)&&timingSafeEqual(Buffer.from(actual),Buffer.from(`Bearer ${expected}`));
 if(!authorized)return Response.json({error:'Access denied.'},{status:401});
 const secret=process.env.MOVEMENT_MEDIA_WORKER_SECRET,url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!secret||!url||!key)return Response.json({error:'Scanner is not configured.'},{status:503});
 try{const built=await buildMovementScanner();const db=createClient<Database>(url,key,{auth:{persistSession:false}});const result=await db.rpc('register_movement_scanner',{p_secret:secret,p_snapshot:built.snapshot,p_built_at:built.builtAt});if(result.error)throw new Error('SCANNER_REGISTRATION_FAILED');return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}catch(error){const code=error instanceof Error&&/^SCANNER_[A-Z_]+$/.test(error.message)?error.message:'SCANNER_PROVISIONING_UNAVAILABLE';return Response.json({error:'Scanner refresh failed. New files remain quarantined.',code},{status:503});}
}
