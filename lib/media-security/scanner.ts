import {Sandbox} from '@vercel/sandbox';
import {createHash} from 'node:crypto';
import {scanScript} from './scan-script';
import {inspectProbe,freshSignatures} from './inspection.mjs';
export type MediaCheck={code:'CLEAN'|'MALWARE'|'INVALID_MEDIA'|'LIMIT_EXCEEDED'|'CHECK_UNAVAILABLE';bytes?:number;mime?:string;duration?:number;signature_updated_at?:string;sha256?:string;snapshot?:string};
export async function scanMovementMedia(bytes:Buffer,limits:{bytes:number;mime:string;maxSeconds:number},snapshot:string):Promise<MediaCheck>{
 let sandbox:Awaited<ReturnType<typeof Sandbox.create>>|undefined;
 try{
  if(bytes.length!==limits.bytes||bytes.length>26214400)return {code:'LIMIT_EXCEEDED'};
  // The snapshot contains tools and official signatures only, never patient content.
  // No application key, user JWT, patient identifier, tag or question enters this VM.
  sandbox=await Sandbox.create({source:{type:'snapshot',snapshotId:snapshot},networkPolicy:'deny-all',persistent:false,timeout:120000,resources:{vcpus:1}});
  const version=await sandbox.runCommand('cat',['/opt/movement/signatures-updated-at']);if(version.exitCode!==0)throw new Error('CHECK_UNAVAILABLE');
  const signatureDate=freshSignatures((await version.stdout()).trim());
  await sandbox.writeFiles([{path:'/vercel/sandbox/source',content:bytes}]);
  const process=await sandbox.runCommand('python3',['-c',scanScript]);
  if(process.exitCode!==0)throw new Error('CHECK_UNAVAILABLE');
  const output=await process.stdout();if(output.length>64000)return {code:'INVALID_MEDIA',snapshot};
  const result=JSON.parse(output);
  if(result.code!=='CLEAN')return {code:['MALWARE','INVALID_MEDIA','LIMIT_EXCEEDED'].includes(result.code)?result.code:'CHECK_UNAVAILABLE',snapshot,signature_updated_at:signatureDate};
  const inspected=inspectProbe(result.probe,limits,bytes.subarray(0,64));
  return {code:'CLEAN',...inspected,signature_updated_at:signatureDate,sha256:createHash('sha256').update(bytes).digest('hex'),snapshot};
 }catch(error){const code=error instanceof Error&&['INVALID_MEDIA','LIMIT_EXCEEDED'].includes(error.message)?error.message as MediaCheck['code']:'CHECK_UNAVAILABLE';return {code,snapshot};}
 finally{if(sandbox)await sandbox.stop().catch(()=>{});}
}
