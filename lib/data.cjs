const {randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto');
const id=()=>randomBytes(12).toString('hex');
const digest=t=>createHash('sha256').update(t).digest('hex');
function hash(p){let s=randomBytes(16).toString('hex');return s+':'+scryptSync(p,s,64).toString('hex')}
function verify(p,h){try{let [s,v]=h.split(':');return timingSafeEqual(Buffer.from(v,'hex'),scryptSync(p,s,64))}catch{return false}}
const safeUser=u=>u&&({id:u.id,email:u.email,role:u.role,name:u.name,active:u.active});
function render(s,data){return String(s||'').replace(/{{(\w+)}}/g,(_,k)=>data[k]||'')}
function local(){
 const s=require('./store.cjs'),db=s.db;
 return {...s,
  enrollments:uid=>uid?db.prepare('SELECT * FROM enrollments WHERE user_id=?').all(uid):db.prepare('SELECT * FROM enrollments').all(),
  completions:uid=>uid?db.prepare('SELECT * FROM completions WHERE user_id=?').all(uid):db.prepare('SELECT * FROM completions').all(),
  enroll:(uid,cid)=>db.prepare('INSERT OR IGNORE INTO enrollments VALUES(?,?)').run(uid,cid),
  complete:(uid,lid)=>db.prepare('INSERT OR IGNORE INTO completions VALUES(?,?)').run(uid,lid),
  removeCompletions:lid=>db.prepare('DELETE FROM completions WHERE lecture_id=?').run(lid),
  removeEnrollments:cid=>db.prepare('DELETE FROM enrollments WHERE course_id=?').run(cid),
  setActive:(uid,active)=>db.prepare('UPDATE users SET active=? WHERE id=? AND role=?').run(+active,uid,'student'),
  students:()=>db.prepare('SELECT id,email,role,name,active FROM users WHERE role=?').all('student'),
  studentsForCourse:cid=>db.prepare('SELECT users.* FROM users JOIN enrollments ON users.id=enrollments.user_id WHERE course_id=?').all(cid),
  logout:t=>db.prepare('DELETE FROM sessions WHERE token=?').run(digest(t))
 };
}
async function mongo(){
 const {MongoClient}=require('mongodb');
 const uri=process.env.MONGODB_URI;
 if(!uri){const error=Error('Set MONGODB_URI in Vercel Project Settings → Environment Variables, then redeploy.');error.code='IIOI_CONFIG';throw error}
 const client=new MongoClient(uri,{maxPoolSize:10,serverSelectionTimeoutMS:10000});
 await client.connect();
 const db=client.db(process.env.MONGODB_DB||'iioi_lms');
 const records=db.collection('records'),users=db.collection('users'),sessions=db.collection('sessions'),enrolls=db.collection('enrollments'),comps=db.collection('completions'),events=db.collection('events');
 await Promise.all([
  records.createIndex({kind:1}),users.createIndex({email:1},{unique:true}),
  sessions.createIndex({expiresAt:1},{expireAfterSeconds:0}),
  enrolls.createIndex({user_id:1}),comps.createIndex({user_id:1})
 ]);
 const get=async(k,i)=>(await records.findOne({_id:k+':'+i}))?.body||null;
 const all=async k=>(await records.find({kind:k}).toArray()).map(r=>r.body);
 const put=async(k,o)=>{o.id ||= id();await records.replaceOne({_id:k+':'+o.id},{_id:k+':'+o.id,kind:k,body:o},{upsert:true});return o};
 const del=async(k,i)=>records.deleteOne({_id:k+':'+i});
 const user=async email=>users.findOne({email:email.toLowerCase()});
 const addUser=async(email,p,role,name)=>{let u={_id:id(),email:email.toLowerCase(),hash:hash(p),role,name,active:1};await users.insertOne(u);return {...u,id:u._id}};
 const normalize=u=>u?{...u,id:u._id}:null;
 const session=async u=>{let t=randomBytes(32).toString('hex');await sessions.insertOne({_id:digest(t),user_id:u.id,expiresAt:new Date(Date.now()+86400000)});return t};
 const auth=async t=>{if(!t)return null;let x=await sessions.findOne({_id:digest(t),expiresAt:{$gt:new Date()}});return x?normalize(await users.findOne({_id:x.user_id,active:1})):null};
 const enroll=async(uid,cid)=>enrolls.updateOne({_id:uid+':'+cid},{$setOnInsert:{user_id:uid,course_id:cid}},{upsert:true});
 const complete=async(uid,lid)=>comps.updateOne({_id:uid+':'+lid},{$setOnInsert:{user_id:uid,lecture_id:lid}},{upsert:true});
 const strip=rows=>rows.map(({_id,...r})=>r);
 const emit=async(type,data,key)=>{
  const eid=key||id();
  try{await events.insertOne({_id:eid,type,date:new Date().toISOString()})}catch(e){if(e.code===11000)return;throw e}
  for(let rule of (await all('rules')).filter(r=>r.enabled&&r.trigger===type)){
   let tpl=await get('templates',rule.templateId);if(!tpl||!tpl.enabled)continue;
   let channel=rule.channel||tpl.channel;
   await put('deliveries',{eventId:eid,ruleId:rule.id,channel,subject:render(tpl.subject,data),body:render(tpl.body,data),userId:data.user_id||'',status:channel==='Website'?'Delivered':'Simulated',date:new Date().toISOString()});
  }
 };
 const store={id,digest,hash,verify,safeUser,get,all,put,del,addUser,session,auth,enroll,complete,emit,close:()=>client.close(),
  user:async email=>normalize(await user(email)),
  enrollments:async uid=>strip(await enrolls.find(uid?{user_id:uid}:{}).toArray()),
  completions:async uid=>strip(await comps.find(uid?{user_id:uid}:{}).toArray()),
  removeCompletions:lid=>comps.deleteMany({lecture_id:lid}),
  removeEnrollments:cid=>enrolls.deleteMany({course_id:cid}),
  setActive:(uid,active)=>users.updateOne({_id:uid,role:'student'},{$set:{active:+active}}),
  students:async()=> (await users.find({role:'student'}).project({_id:1,email:1,role:1,name:1,active:1}).toArray()).map(normalize).map(safeUser),
  studentsForCourse:async cid=>{let es=await enrolls.find({course_id:cid}).toArray();return (await users.find({_id:{$in:es.map(e=>e.user_id)}}).toArray()).map(normalize)},
  logout:t=>sessions.deleteOne({_id:digest(t)})
 };
 // Stable IDs and insert-only upserts make seeding safe across cold starts.
 const meta=db.collection('meta');
 if(!await meta.findOne({_id:'seed-v1'})){
  if(process.env.VERCEL&&process.env.DEMO_MODE!=='true'&&!process.env.DEMO_PASSWORD){const error=Error('Set DEMO_PASSWORD before seeding production, or enable DEMO_MODE for a private demo.');error.code='IIOI_CONFIG';throw error}
  if(process.env.DEMO_PASSWORD&&process.env.DEMO_PASSWORD.length<12)throw Error('DEMO_PASSWORD must be at least 12 characters.');
  const seed=require('./seed-data.json');
  for(const u of seed.users){
   const password=process.env.DEMO_PASSWORD||({admin:'DemoAdmin2026!',student:'DemoStudent2026!',teacher:'DemoTeacher2026!'}[u.role]&&u.email.endsWith('@iioi.demo')?{admin:'DemoAdmin2026!',student:'DemoStudent2026!',teacher:'DemoTeacher2026!'}[u.role]:randomBytes(32).toString('hex'));
   await users.updateOne({_id:u.id},{$setOnInsert:{email:u.email,name:u.name,role:u.role,active:1,hash:hash(password)}},{upsert:true});
  }
  if(seed.records.length)await records.bulkWrite(seed.records.map(({kind,body})=>({updateOne:{filter:{_id:kind+':'+body.id},update:{$setOnInsert:{kind,body}},upsert:true}})));
  for(const e of seed.enrollments)await enroll(e.user_id,e.course_id);
  for(const c of seed.completions)await complete(c.user_id,c.lecture_id);
  await meta.updateOne({_id:'seed-v1'},{$set:{done:true}},{upsert:true});
 }
 return store;
}
async function getStore(){
 if(!globalThis.__iioiStorePromise){
  globalThis.__iioiStorePromise=(async()=>{
   if(process.env.MONGODB_URI||process.env.VERCEL)return mongo();
   return local();
  })().catch(e=>{globalThis.__iioiStorePromise=undefined;throw e});
 }
 return globalThis.__iioiStorePromise;
}
module.exports={getStore};
