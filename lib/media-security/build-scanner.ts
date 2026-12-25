import {Sandbox} from '@vercel/sandbox';
// Only trusted packages and synthetic test fixtures enter this image. Never use
// this provisioning path for an uploaded recording, and never snapshot a scan VM.
export async function buildMovementScanner(){
 const sandbox=await Sandbox.create({image:'vercel/sandbox/universal@sha256:78064682bc28570147a4a9fb0f16cab97ae260cee2bfc94c82ed03a3f5827a3b',persistent:false,timeout:300000,resources:{vcpus:1}});
 let snapshotted=false;
 try{
  const directory=await sandbox.runCommand('mkdir',['-m','700','-p','/vercel/sandbox']);
  if(directory.exitCode!==0)throw new Error('SCANNER_DIRECTORY_UNAVAILABLE');
  const install=await sandbox.runCommand({cmd:'bash',args:['-lc',"apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends clamav ffmpeg python3 >/tmp/install.log 2>&1 && printf 'DatabaseDirectory /var/lib/clamav\\nDatabaseMirror database.clamav.net\\nDatabaseOwner clamav\\n' >/tmp/freshclam.conf && freshclam --config-file=/tmp/freshclam.conf --stdout >/tmp/signatures.log 2>&1 && test -s /var/lib/clamav/daily.cvd && test -s /var/lib/clamav/main.cvd && mkdir -p /opt/movement && date -u +%FT%TZ >/opt/movement/signatures-updated-at"],sudo:true});
  if(install.exitCode!==0)throw new Error('SCANNER_BUILD_UNAVAILABLE');
  await sandbox.updateNetworkPolicy('deny-all');
  const check=await sandbox.runCommand('python3',['-c',"import subprocess,os\np='/vercel/sandbox/check-eicar';open(p,'w').write(r'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')\nr=subprocess.run(['clamscan','--no-summary','--infected',p],capture_output=True);os.unlink(p);assert r.returncode==1\n"]);
  if(check.exitCode!==0)throw new Error('SCANNER_SELF_TEST_FAILED');
  const snapshot=await sandbox.snapshot({expiration:36*3600000});snapshotted=true;
  return {snapshot:snapshot.snapshotId,builtAt:new Date().toISOString()};
 }finally{if(!snapshotted)await sandbox.stop().catch(()=>{});}
}
