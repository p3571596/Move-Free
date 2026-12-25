'use client';
import {useEffect} from 'react';
export function useMovementDeepLink(availableIds:string){
 useEffect(()=>{
  const open=(hash:string)=>{if(!hash.startsWith('#movement-'))return;const target=document.getElementById(hash.slice(1));if(target instanceof HTMLDetailsElement){target.open=true;target.scrollIntoView({block:'start'});}};
  const changed=()=>open(window.location.hash);
  // Next Link uses pushState for same-page anchors, which does not emit hashchange.
  const clicked=(event:MouseEvent)=>{const node=event.target;if(!(node instanceof Element))return;const anchor=node.closest('a');if(!anchor)return;const url=new URL(anchor.href,window.location.href);if(url.origin===window.location.origin&&url.pathname===window.location.pathname)open(url.hash);};
  changed();window.addEventListener('hashchange',changed);document.addEventListener('click',clicked,true);
  return()=>{window.removeEventListener('hashchange',changed);document.removeEventListener('click',clicked,true);};
 },[availableIds]);
}
