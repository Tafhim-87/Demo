// Run after npm run build. Exercise the actual compiled Next.js route.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'iioi-api-'));
process.env.DATA_DIR=dir;
delete process.env.OPENAI_API_KEY;
globalThis.AsyncLocalStorage=require('node:async_hooks').AsyncLocalStorage;
const {NextRequest}=require('next/server');
const {routeModule}=require('../.next/server/app/api/[...path]/route.js');
async function request(route,method='GET',body,cookie){
 const headers={};if(body)headers['content-type']='application/json';if(cookie)headers.cookie=cookie;
 const req=new NextRequest('http://localhost/api/'+route,{method,headers,body:body?JSON.stringify(body):undefined});
 const res=await routeModule.userland[method](req,{params:Promise.resolve({path:route.split('/')})});
 return {status:res.status,json:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
}
(async()=>{
 let pub=await request('public');assert.equal(pub.status,200);assert.equal(pub.json.courses.length,5);
 let login=await request('login','POST',{email:'admin@iioi.demo',password:'DemoAdmin2026!'});
 assert.equal(login.status,200);assert.equal(login.json.user.role,'admin');assert.ok(login.cookie);
 let admin=await request('admin','GET',undefined,login.cookie);assert.equal(admin.status,200);assert.ok(admin.json.students.length);
 const chat=require('../.next/server/app/api/chat/route.js').routeModule.userland;
 let cfg=await (await chat.GET()).json();assert.equal(cfg.provider,'demo');
 let chatReq=new NextRequest('http://localhost/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode:'public',messages:[{role:'user',content:'What courses are available?'}]})});
 let chatRes=await chat.POST(chatReq);assert.equal(chatRes.status,200);assert.match((await chatRes.json()).reply,/Quran Learning/);
 let settings=await request('admin/chat-settings','GET',undefined,login.cookie);assert.equal(settings.status,200);assert.equal(settings.json.enabled,true);
 console.log('Compiled API smoke test passed');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
