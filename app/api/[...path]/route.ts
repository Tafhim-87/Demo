import { NextRequest, NextResponse } from 'next/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const hits=new Map<string,{n:number,t:number}>();
async function runUnsafe(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
 const origin=req.headers.get('origin');
 if(req.method!=='GET'&&origin&&new URL(origin).host!==req.headers.get('host'))return NextResponse.json({error:'Invalid origin'},{status:403});
 const {path}=await params;
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]||'local';
 if(['login','demo-login','register','apply','track'].includes(path[0])){
 let k=ip+path[0],h=hits.get(k);if(!h||h.t<Date.now())h={n:0,t:Date.now()+60000};h.n++;hits.set(k,h);
 if(h.n>30)return NextResponse.json({error:'Please try again later'},{status:429});
 }
 let body={};if(req.method!=='GET'&&req.method!=='DELETE'){try{let raw=await req.text();if(raw.length>3000000)return NextResponse.json({error:'Request too large'},{status:413});body=raw?JSON.parse(raw):{}}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}}
 const {handle}=require('../../../lib/service.cjs');
 const r=await handle(req.method,path.join('/'),body,req.cookies.get('iioi_session')?.value);
 if(r.file)return new NextResponse(new Uint8Array(r.file),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="study-material.pdf"','Cache-Control':'private, no-store'}});
 const res=NextResponse.json(r.body,{status:r.status||200,headers:{'Cache-Control':'no-store'}});
 if(r.token||r.clear)res.cookies.set('iioi_session',r.token||'',{httpOnly:true,sameSite:'lax',secure:process.env.COOKIE_SECURE==='true',path:'/',maxAge:r.clear?0:86400});
 return res;
}
async function run(req:NextRequest,context:{params:Promise<{path:string[]}>}){
 try{return await runUnsafe(req,context)}
 catch(error){
  const {path}=await context.params;
  console.error('IIOI API request failed',req.method,path.join('/'),error);
  const detail=error instanceof Error && (error as Error & {code?:string}).code==='IIOI_CONFIG'
   ? error.message
   : process.env.NODE_ENV==='development'&&error instanceof Error
    ? 'Development error: '+error.message
    : 'Server error. Check the server log.';
  return NextResponse.json({error:detail},{status:500,headers:{'Cache-Control':'no-store'}})
 }
}
export const GET=run;export const POST=run;export const PUT=run;export const DELETE=run;
