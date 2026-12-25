'use client';
import {useEffect,useState} from 'react';
export function MovementPlayback({id}:{id:string}){
 const [playing,setPlaying]=useState(false),[expires,setExpires]=useState(0),[error,setError]=useState('');
 useEffect(()=>{if(!expires)return;const timer=setTimeout(()=>{setPlaying(false);setError('Playback session ended. Load the video again to recheck access.');},Math.max(0,expires-Date.now()));return()=>clearTimeout(timer);},[expires]);
 return <div className="form">{playing?<video src={`/api/movement-video?id=${encodeURIComponent(id)}&until=${expires}`} controls playsInline preload="metadata" aria-label="Private patient movement video" style={{width:'100%',maxHeight:360,background:'#142c24',borderRadius:12}} onError={()=>{setPlaying(false);setError('Video unavailable, access changed, or format unsupported. Try again or contact your clinic.');}}/>:null}<button className="secondary-button" type="button" onClick={()=>{setExpires(Date.now()+60000);setPlaying(true);setError('');}}>Load private movement video</button>{error?<p role="alert">{error}</p>:null}</div>;
}
