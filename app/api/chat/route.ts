import {NextRequest,NextResponse} from 'next/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const limits=new Map<string,{count:number,until:number}>();
export async function GET(){
 try{
  const {settings}=require('../../../lib/chat.cjs');const cfg=await settings();
  return NextResponse.json({enabled:cfg.enabled,welcome:cfg.welcome,provider:process.env.OPENAI_API_KEY?'openai':'demo'},{headers:{'Cache-Control':'no-store'}});
 }catch(error){console.error('Chat configuration failed',error);return NextResponse.json({error:'Chat unavailable'},{status:500})}
}
export async function POST(req:NextRequest){
 try{
  const origin=req.headers.get('origin');
  if(origin&&new URL(origin).host!==req.headers.get('host'))return NextResponse.json({error:'Invalid origin'},{status:403});
  const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'local',now=Date.now();
  if(limits.size>5000)for(const [k,v] of limits)if(v.until<now)limits.delete(k);
  let limit=limits.get(ip);if(!limit||limit.until<now)limit={count:0,until:now+60000};
  limit.count++;limits.set(ip,limit);
  if(limit.count>20)return NextResponse.json({error:'Too many messages. Please wait a minute.'},{status:429});
  const raw=await req.text();if(raw.length>30000)return NextResponse.json({error:'Message too large'},{status:413});
  let body;try{body=JSON.parse(raw)}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const {reply}=require('../../../lib/chat.cjs');
  const result=await reply(body,req.cookies.get('iioi_session')?.value);
  if(result.error)return NextResponse.json({error:result.error},{status:result.status||500});
  return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  if(error?.name==='ZodError')return NextResponse.json({error:'Invalid chat message'},{status:400});
  console.error('Chat request failed',error instanceof Error?error.name:'Unknown error');
  return NextResponse.json({error:'Chat service unavailable. Please try again.'},{status:503});
 }
}
