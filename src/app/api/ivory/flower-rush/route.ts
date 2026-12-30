import {rushAction} from "@/features/ivory/flower-rush-server";
export const dynamic="force-dynamic";
export async function POST(req:Request){
  if(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin&&req.headers.get("origin")!=="https://sistersflowers.vn")return Response.json({ok:false},{status:403});
  if(Number(req.headers.get("content-length")||0)>2048)return Response.json({ok:false},{status:413});
  let body:unknown;try{const raw=await req.text();if(raw.length>2048)return Response.json({ok:false},{status:413});body=JSON.parse(raw);}catch{return Response.json({ok:false},{status:400});}
  if(!body||typeof body!=="object")return Response.json({ok:false},{status:400});
  const {token,action,a,b}=body as Record<string,unknown>;
  if(typeof token!=="string"||!(action==="view"||action==="start"||action==="move"||action==="finish"))return Response.json({ok:false},{status:400});
  const result=await rushAction({token,action,a:typeof a==="number"?a:undefined,b:typeof b==="number"?b:undefined});
  return Response.json(result?{ok:true,...result}:{ok:false},{status:result?200:404,headers:{"cache-control":"no-store"}});
}
