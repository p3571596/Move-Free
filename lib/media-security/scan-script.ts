// Scanner stdout is limited to coded outcomes and selected technical metadata.
// Raw tool stderr, media tags, attachments and uploaded names stay inside the VM.
export const scanScript=String.raw`
import subprocess,json,sys
P='/vercel/sandbox/source'
def out(code,**fields):
 print(json.dumps(dict(code=code,**fields)));sys.exit(0)
try:
 v=subprocess.run(['clamscan','--no-summary','--infected','--max-filesize=26M','--max-scansize=30M','--alert-exceeds-max=yes','--',P],capture_output=True,timeout=45)
 if v.returncode==1:out('MALWARE')
 if v.returncode!=0:out('CHECK_UNAVAILABLE')
 p=subprocess.run(['ffprobe','-v','error','-protocol_whitelist','file','-probesize','5000000','-analyzeduration','5000000','-show_entries','format=format_name,duration:stream=codec_type,codec_name,width,height,channels:stream_disposition=attached_pic','-of','json',P],capture_output=True,timeout=20)
 if p.returncode!=0 or len(p.stdout)>64000:out('INVALID_MEDIA')
 data=json.loads(p.stdout);streams=[]
 if len(data.get('streams',[]))>2:out('INVALID_MEDIA')
 for s in data.get('streams',[]):
  if s.get('codec_type') not in ['video','audio'] or s.get('codec_name') not in ['h264','hevc','vp8','vp9','av1','aac','opus','vorbis','mp3','pcm_s16le','pcm_s24le']:out('INVALID_MEDIA')
  clean={k:s[k] for k in ['codec_type','codec_name','width','height','channels'] if k in s}
  if any(not isinstance(clean[k],(int,float)) for k in ['width','height','channels'] if k in clean):out('INVALID_MEDIA')
  clean['disposition']={'attached_pic':bool(s.get('disposition',{}).get('attached_pic',False))};streams.append(clean)
 f=data.get('format',{});formats=str(f.get('format_name','')).split(',')
 if any(x not in ['mov','mp4','m4a','3gp','3g2','mj2','matroska','webm'] for x in formats):out('INVALID_MEDIA')
 probe={'streams':streams,'format':{'format_name':','.join(formats),'duration':float(f.get('duration',0))}}
 if not (0<probe['format']['duration']<=60):out('LIMIT_EXCEEDED')
 d=subprocess.run(['ffmpeg','-v','error','-xerror','-protocol_whitelist','file','-i',P,'-map','0:v:0','-map','0:a?','-f','null','-'],capture_output=True,timeout=40)
 if d.returncode!=0:out('INVALID_MEDIA')
 out('CLEAN',probe=probe)
except subprocess.TimeoutExpired:out('CHECK_UNAVAILABLE')
except Exception:out('INVALID_MEDIA')
`;
