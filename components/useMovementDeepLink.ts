'use client';
import {useEffect} from 'react';
export function useMovementDeepLink(availableIds:string){
 useEffect(()=>{const open=()=>{if(!window.location.hash.startsWith('#movement-'))return;const target=document.getElementById(window.location.hash.slice(1));if(target instanceof HTMLDetailsElement){target.open=true;target.scrollIntoView({block:'start'});}};open();window.addEventListener('hashchange',open);return()=>window.removeEventListener('hashchange',open);},[availableIds]);
}
