const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'iioi-chat-test-'));
delete process.env.OPENAI_API_KEY;
const {reply}=require('../lib/chat.cjs');
const {handle}=require('../lib/service.cjs');
test('public demo chat, protected drafting, and chatbot settings',async()=>{
 const message={role:'user',content:'What courses are available?'};
 let r=await reply({mode:'public',messages:[message]});
 assert.equal(r.provider,'demo');assert.match(r.reply,/Quran Learning/);
 assert.equal((await reply({mode:'admin',messages:[message]})).status,403);
 const token=(await handle('POST','login',{email:'admin@iioi.demo',password:'DemoAdmin2026!'})).token;
 r=await reply({mode:'admin',messages:[{role:'user',content:'Draft admission approval'}]},token);
 assert.match(r.reply,/{{student_name}}/);
 assert.equal((await handle('POST','admin/chat-settings',{enabled:false,welcome:'Welcome',instructions:''},token)).body.enabled,false);
 assert.equal((await reply({mode:'public',messages:[message]})).status,403);
});
test('configured provider sends a bounded Responses API request',async()=>{
 const original=global.fetch;process.env.OPENAI_API_KEY='test-key';
 global.fetch=async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  const body=JSON.parse(options.body);assert.equal(body.store,false);assert.equal(body.input[0].role,'user');
  return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'A draft message'}]}]})};
 };
 try{
  const token=(await handle('POST','login',{email:'admin@iioi.demo',password:'DemoAdmin2026!'})).token;
  const r=await reply({mode:'admin',messages:[{role:'user',content:'Draft a reminder'}]},token);
  assert.equal(r.provider,'openai');assert.equal(r.reply,'A draft message');
 }finally{global.fetch=original;delete process.env.OPENAI_API_KEY}
});
