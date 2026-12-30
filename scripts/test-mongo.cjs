// Uses an isolated database. Set MONGODB_URI to a test MongoDB server.
const assert=require('node:assert/strict');
if(!process.env.MONGODB_URI)throw Error('Set MONGODB_URI to run the MongoDB integration test');
process.env.MONGODB_DB='iioi_test_'+require('node:crypto').randomBytes(8).toString('hex');
process.env.DEMO_MODE='true';
const {MongoClient}=require('mongodb');
const {handle}=require('../lib/service.cjs');
(async()=>{
 try{
  let pub=await handle('GET','public',{});assert.equal(pub.body.courses.length,5);
  let admin=(await handle('POST','demo-login',{role:'admin'})).token;
  let student=(await handle('POST','demo-login',{role:'student'})).token;
  const initialStudents=(await handle('GET','admin',{},admin)).body.students.length;
  let a=(await handle('POST','apply',{name:'Mongo Learner',father:'Demo Father',mother:'Demo Mother',email:'mongo@example.test',mobile:'01700000000',address:'Dhaka',background:'School',courseId:'quran-reading-practice'})).body;
  assert.equal((await handle('POST','admin/applications/'+a.id,{status:'Approved'},admin)).body.status,'Approved');
  assert.equal((await handle('GET','learn/l1-0-0',{},student)).status,403);
  await handle('POST','complete',{id:'l0-1-0'},student);
  await handle('POST','complete',{id:'l0-1-0'},student);
  assert.equal((await handle('GET','me',{},student)).body.completed.length,4);
  assert.equal((await handle('GET','admin',{},admin)).body.students.length,initialStudents+1);
  console.log('MongoDB integration test passed');
 }finally{
  try{const store=await require('../lib/data.cjs').getStore();await store.close?.()}catch{}
  const client=new MongoClient(process.env.MONGODB_URI);await client.connect();
  try{await client.db(process.env.MONGODB_DB).dropDatabase()}finally{await client.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
