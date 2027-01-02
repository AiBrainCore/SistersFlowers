/** Web retry key is scoped to the visitor's existing conversation. */
export function webMessageExternalId(value:unknown){
  if(typeof value!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value))return undefined;
  return "web:"+value.toLowerCase();
}
export type PendingWebMessage={signature:string;id:string};
export function webMessageAttempt(previous:PendingWebMessage|null,signature:string,makeId:()=>string):PendingWebMessage{
  return previous?.signature===signature?previous:{signature,id:makeId()};
}
