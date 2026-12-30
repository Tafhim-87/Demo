// Load the native module at runtime so Next.js does not bundle its node: URL.
const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
const {randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto');
const fs=require('node:fs'), path=require('node:path');
const dir=process.env.DATA_DIR||path.join(process.cwd(),'.data');fs.mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'iioi.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS records(kind TEXT,id TEXT,body TEXT,PRIMARY KEY(kind,id));
CREATE INDEX IF NOT EXISTS records_kind ON records(kind);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,hash TEXT,role TEXT,name TEXT,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS completions(user_id TEXT,lecture_id TEXT,PRIMARY KEY(user_id,lecture_id));
CREATE TABLE IF NOT EXISTS enrollments(user_id TEXT,course_id TEXT,PRIMARY KEY(user_id,course_id));
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,body TEXT);
`);
const id=()=>randomBytes(12).toString('hex');
const get=(k,i)=>{let r=db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get(k,i);return r?JSON.parse(r.body):null};
const all=k=>db.prepare('SELECT body FROM records WHERE kind=? ORDER BY rowid').all(k).map(r=>JSON.parse(r.body));
const put=(k,o)=>{o.id ||= id();db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body').run(k,o.id,JSON.stringify(o));return o};
const del=(k,i)=>db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(k,i);
function hash(p){let s=randomBytes(16).toString('hex');return s+':'+scryptSync(p,s,64).toString('hex')}
function verify(p,h){try{let [s,v]=h.split(':');return timingSafeEqual(Buffer.from(v,'hex'),scryptSync(p,s,64))}catch{return false}}
function user(email){return db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase())}
function addUser(email,p,role,name){let i=id();db.prepare('INSERT INTO users(id,email,hash,role,name) VALUES(?,?,?,?,?)').run(i,email.toLowerCase(),hash(p),role,name);return user(email)}
const safeUser=u=>u&&({id:u.id,email:u.email,role:u.role,name:u.name,active:u.active});
const digest=t=>createHash('sha256').update(t).digest('hex');
function session(u){let t=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(t),u.id,Date.now()+86400000);return t}
function auth(t){if(!t)return null;return db.prepare('SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>? AND active=1').get(digest(t),Date.now())}
function emit(type,data,key){let eid=key||id();if(db.prepare('SELECT id FROM events WHERE id=?').get(eid))return;
 db.prepare('INSERT INTO events VALUES(?,?)').run(eid,JSON.stringify({type,date:new Date().toISOString()}));
 for(let rule of all('rules').filter(r=>r.enabled&&r.trigger===type)){let tpl=get('templates',rule.templateId);if(!tpl||!tpl.enabled)continue;
 let render=s=>String(s||'').replace(/{{(\w+)}}/g,(_,k)=>data[k]||'');
 let channel=rule.channel||tpl.channel;
 put('deliveries',{eventId:eid,ruleId:rule.id,channel,subject:render(tpl.subject),body:render(tpl.body),userId:data.user_id||'',status:channel==='Website'?'Delivered':'Simulated',date:new Date().toISOString()});
 }
}
function seed(){if(db.prepare('SELECT count(*) n FROM users').get().n)return;
 addUser('admin@iioi.demo',process.env.DEMO_PASSWORD||'DemoAdmin2026!','admin','Institute Admin');
 let student=addUser('student@iioi.demo',process.env.DEMO_PASSWORD||'DemoStudent2026!','student','Abdullah Rahman');
 addUser('teacher@iioi.demo',process.env.DEMO_PASSWORD||'DemoTeacher2026!','teacher','Muhammad Hasan');
 let teachers=['Shaikh Abdul Malek Azhari','Ustadh Mahmud Hasan','Hafez Abdullah Al Mamun','Mufti Yusuf Ahmed','Ustadh Naim Rahman'];
 teachers.forEach((name,i)=>put('teachers',{id:'t'+i,name,qualification:['Quran & Islamic Studies','Arabic Language','Tajweed Specialist','Islamic Studies','Arabic Literature'][i]}));
 let names=['Quran Learning & Tajweed','Quran Reading & Tajweed Practice','Quran Understanding','Arabic Language Course — Level 1','Arabic Language Course — Level 2'];
 let courses=names.map((title,i)=>put('courses',{id:['quran-learning-tajweed','quran-reading-practice','quran-understanding','arabic-level-1','arabic-level-2'][i],title,bn:['কুরআন লার্নিং এন্ড তাজবীদ','কুরআন তিলাওয়াত অনুশীলন','কুরআন অনুধাবন','আরবি ভাষা কোর্স','আরবি ভাষা কোর্স'][i],category:i<3?'Quran':'Arabic',level:i===4?'Intermediate':'Beginner',duration:'12 weeks',fee:[300,400,500,600,700][i],teacherId:'t'+i,published:true,banner:i,description:'Build a strong foundation through guided lessons, practical exercises and regular mentor feedback.',objectives:'Understand the fundamentals\nPractice with guided exercises\nApply learning with confidence',syllabus:'Foundations\nGuided practice\nReview and assessment',schedule:'Friday · 8:00 PM'}));
 courses.slice(0,3).forEach((c,i)=>{for(let j=0;j<3;j++){let ch=put('chapters',{id:'c'+i+'-'+j,courseId:c.id,title:['Foundations','Guided practice','Review & application'][j],order:j});for(let k=0;k<3;k++)put('lectures',{id:'l'+i+'-'+j+'-'+k,chapterId:ch.id,courseId:c.id,title:['Introduction','Core principles','Practice session'][k]+' · '+(j+1),order:k,published:true,video:'/sample.webm',notes:'Review the key principles and practice slowly before the next lesson.',material:'/study-notes.txt'})}});
 db.prepare('INSERT INTO enrollments VALUES(?,?)').run(student.id,courses[0].id);
 for(let j=0;j<3;j++)db.prepare('INSERT INTO completions VALUES(?,?)').run(student.id,'l0-0-'+j);
 let first=['Ayesha','Fatima','Mahmud','Yusuf','Maryam','Naim','Hafsa','Imran','Sadia','Rafi','Sumaiya'];
 first.forEach((n,i)=>{let u=addUser(n.toLowerCase()+'@example.test',randomBytes(24).toString('hex'),'student',n+' Ahmed');db.prepare('INSERT INTO enrollments VALUES(?,?)').run(u.id,courses[i%5].id)});
 for(let i=0;i<9;i++)put('applications',{id:'IIOI-'+(1001+i),name:first[i]+' Rahman',email:first[i].toLowerCase()+'@example.test',mobile:'01700000000',father:'Demo Father',mother:'Demo Mother',address:'Dhaka',background:'Secondary',courseId:courses[i%5].id,status:i<5?'Pending':i<7?'Approved':'Under Review',date:new Date(Date.now()-i*86400000).toISOString(),notes:''});
 let types=['application_received','admission_approved','admission_rejected','account_created','lecture_published','course_announced','course_reminder','course_completed'];
 let labels=['Admission Application Received','Admission Approved','Admission Rejected','Student Account Created','New Lecture Published','New Course Announcement','Course Reminder','Course Completion'];
 types.forEach((t,i)=>{let tpl=put('templates',{id:'tpl'+i,name:labels[i],subject:labels[i],body:'Assalamu Alaikum {{student_name}}, '+labels[i]+' for {{course_name}}. — {{institute_name}}',channel:'Website',enabled:true,updated:new Date().toISOString()});put('rules',{id:'rule'+i,name:labels[i],trigger:t,templateId:tpl.id,channel:'Website',enabled:true})});
 put('deliveries',{subject:'Welcome to your learning space',body:'Your Quran Learning & Tajweed course is ready.',channel:'Website',status:'Delivered',userId:student.id,date:new Date().toISOString()});
}
seed();
module.exports={db,id,get,all,put,del,hash,verify,user,addUser,safeUser,session,auth,digest,emit};
