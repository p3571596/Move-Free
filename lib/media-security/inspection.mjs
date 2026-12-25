// No AI, external media URLs, uploaded filenames, metadata tags or free-text output.
export const inspectionVersion='movement-inspector-v1';
export function inspectProbe(probe,{bytes,mime,maxSeconds},header){
 if(!Number.isInteger(bytes)||bytes<1||bytes>26214400)throw new Error('LIMIT_EXCEEDED');
 const iso=header.subarray(4,8).toString('ascii')==='ftyp';
 const webm=header.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
 if((mime==='video/webm'&&!webm)||(mime!=='video/webm'&&!iso))throw new Error('INVALID_MEDIA');
 if(!probe||typeof probe!=='object'||!Array.isArray(probe.streams)||!probe.format)throw new Error('INVALID_MEDIA');
 const duration=Number(probe.format.duration);const formats=String(probe.format.format_name).split(',');
 if(!Number.isFinite(duration)||duration<=0||duration>maxSeconds)throw new Error('LIMIT_EXCEEDED');
 if(mime==='video/webm'?!formats.some(f=>f==='webm'||f==='matroska'):!formats.some(f=>f==='mp4'||f==='mov'))throw new Error('INVALID_MEDIA');
 let videos=0;
 for(const stream of probe.streams){
  if(stream.codec_type==='video'){
   videos++;if(!['h264','hevc','vp8','vp9','av1'].includes(stream.codec_name)||!Number.isInteger(stream.width)||!Number.isInteger(stream.height)||stream.width<1||stream.height<1||stream.width>4096||stream.height>4096||stream.width*stream.height>8847360||stream.disposition?.attached_pic)throw new Error('INVALID_MEDIA');
  }else if(stream.codec_type==='audio'){
   if(!['aac','opus','vorbis','mp3','pcm_s16le','pcm_s24le'].includes(stream.codec_name)||Number(stream.channels)>2)throw new Error('INVALID_MEDIA');
  }else throw new Error('INVALID_MEDIA');
 }
 if(videos!==1||probe.streams.length>2)throw new Error('INVALID_MEDIA');
 return {duration,mime,bytes};
}
export function freshSignatures(value,now=Date.now()){
 const timestamp=Date.parse(value);if(!Number.isFinite(timestamp)||timestamp<now-36*3600000||timestamp>now+300000)throw new Error('CHECK_UNAVAILABLE');return new Date(timestamp).toISOString();
}
