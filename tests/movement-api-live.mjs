import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServerClient} from '@supabase/ssr';
const url=process.env.MOVEMENT_TEST_URL,key=process.env.MOVEMENT_TEST_KEY,password=process.env.MOVEMENT_TEST_PASSWORD,base=process.env.MOVEMENT_TEST_BASE;
if(!url?.includes('hkzmzbxkgdenxvxrcwiw')||!key||!password||!base?.startsWith('https://move-free-'))throw new Error('Isolated preview configuration required');
const {submission}=JSON.parse(fs.readFileSync('work/movement-live-result.json'));
const endpoint=`${base}/api/movement-video?id=${submission}&until=${Date.now()+60000}`;
assert.equal((await fetch(endpoint)).status,401);
for(const user of [1,2,3,4,5]){
 const jar=new Map();const db=createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:items=>items.forEach(x=>jar.set(x.name,x.value))}});
 assert.ifError((await db.auth.signInWithPassword({email:`movement-synthetic-${user}@example.invalid`,password})).error);
 const cookie=[...jar].map(([n,v])=>`${n}=${v}`).join('; '),r=await fetch(endpoint,{headers:{Cookie:cookie}});
 assert.equal(r.status,user<3?200:404);if(user<3){assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('content-type'),'video/webm');assert((await r.arrayBuffer()).byteLength>0);const range=await fetch(endpoint,{headers:{Cookie:cookie,Range:'bytes=0-99'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,100);}
 assert.equal((await fetch(`${base}/api/movement-video?id=${submission}&until=${Date.now()-1000}`,{headers:{Cookie:cookie}})).status,410);
 assert.equal((await fetch(`${base}/api/movement-video?id=${submission}&until=${Date.now()+3600000}`,{headers:{Cookie:cookie}})).status,410);
 await db.auth.signOut({scope:'local'});
}
console.log('PASS: hosted API anonymous401, patient/clinician200, outsider/admin404, media range206, no-store, expired/future playback window410. No bearer playback links.');
