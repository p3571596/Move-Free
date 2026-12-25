import test from 'node:test';import assert from 'node:assert/strict';
import {inspectProbe,freshSignatures} from '../lib/media-security/inspection.mjs';
const header=Buffer.from([0x1a,0x45,0xdf,0xa3]);const limits={bytes:1200,mime:'video/webm',maxSeconds:30};
const good=()=>({format:{format_name:'matroska,webm',duration:'2'},streams:[{codec_type:'video',codec_name:'vp8',width:320,height:240,disposition:{attached_pic:0}}]});
test('media inspection accepts measured short supported video and refuses wrong headers/limits/attachments',()=>{
 assert.deepEqual(inspectProbe(good(),limits,header),{duration:2,mime:'video/webm',bytes:1200});
 for(const mutation of [p=>p.format.duration='NaN',p=>p.format.duration='31',p=>p.streams[0].width=50000,p=>p.streams.push({codec_type:'attachment',codec_name:'png'}),p=>p.streams[0].disposition.attached_pic=1,p=>p.streams[0].codec_name='unknown',p=>p.streams.push({...p.streams[0]})]){const p=good();mutation(p);assert.throws(()=>inspectProbe(p,limits,header));}
 assert.throws(()=>inspectProbe(good(),limits,Buffer.from('not a video')));assert.throws(()=>inspectProbe(good(),{...limits,bytes:26214401},header));
});
test('expired, malformed and future signature refresh timestamps fail closed',()=>{
 const now=Date.now();assert(freshSignatures(new Date(now).toISOString(),now));for(const value of ['bad',new Date(now-37*3600000).toISOString(),new Date(now+600000).toISOString()])assert.throws(()=>freshSignatures(value,now));
});
