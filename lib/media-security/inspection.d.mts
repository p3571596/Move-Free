export const inspectionVersion:string;
export function inspectProbe(probe:unknown,limits:{bytes:number;mime:string;maxSeconds:number},header:Buffer):{duration:number;mime:string;bytes:number};
export function freshSignatures(value:string,now?:number):string;
