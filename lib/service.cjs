const s=require('./store.cjs');
const {z}=require('zod');
const admission=z.object({name:z.string().trim().min(2).max(100),father:z.string().min(2).max(100),mother:z.string().min(2).max(100),email:z.email().max(254),mobile:z.string().regex(/^[+0-9 -]{10,18}$/),address:z.string().min(3).max(300),courseId:z.string().min(1),background:z.string().min(2).max(200),extra:z.string().max(1000).optional()});
const kinds=['courses','chapters','lectures','teachers','applications','templates','rules','deliveries'];
const fail=(status,message)=>({status,body:{error:message}});
function handle(method,route,b,token){
 let u=s.auth(token), admin=u?.role==='admin', parts=route.split('/'), [action,kind,ident]=parts;
 let course=id=>s.get('courses',id);
 let vars=(a)=>({student_name:a.name,student_email:a.email,course_name:course(a.courseId)?.title||'',application_id:a.id,student_id:a.userId||'',institute_name:'International Islamic Open Institute',user_id:a.userId||''});
 try{
 const demoEnabled=process.env.DEMO_MODE==='true'||(process.env.NODE_ENV!=='production'&&process.env.DEMO_MODE!=='false');
 if(action==='demo-login'&&method==='POST'){
 if(!demoEnabled)return fail(403,'Demo sign-in is disabled');
 let v=z.object({role:z.enum(['admin','student'])}).parse(b);
 let x=s.user(v.role==='admin'?'admin@iioi.demo':'student@iioi.demo');
 if(!x||!x.active||x.role!==v.role)return fail(403,'Demo account unavailable');
 return {body:{user:s.safeUser(x)},token:s.session(x)};
 }
 if(action==='login'&&method==='POST'){
 let v=z.object({email:z.email(),password:z.string().min(1).max(200),role:z.enum(['admin','student']).optional()}).parse(b);
 let x=s.user(v.email);if(!x||!x.active||!s.verify(v.password,x.hash)||(v.role&&x.role!==v.role))return fail(401,'Invalid credentials for the selected account type');
 return {body:{user:s.safeUser(x)},token:s.session(x)};
 }
 if(action==='register'&&method==='POST'){
 let v=z.object({email:z.email(),name:z.string().min(2).max(100),password:z.string().min(10).max(200)}).parse(b);
 if(s.user(v.email))return fail(409,'Email already registered');
 let x=s.addUser(v.email,v.password,'student',v.name);s.emit('account_created',{student_name:x.name,user_id:x.id,institute_name:'IIOI'},'account-'+x.id);
 return {body:{user:s.safeUser(x)},token:s.session(x)};
 }
 if(action==='logout'&&method==='POST'){if(token)s.db.prepare('DELETE FROM sessions WHERE token=?').run(s.digest(token));return {body:{ok:true},clear:true}}
 if(action==='public'&&method==='GET')return {body:{courses:s.all('courses').filter(c=>c.published),teachers:s.all('teachers'),user:s.safeUser(u),demoEnabled}};
 if(action==='apply'&&method==='POST'){
 let v=admission.parse(b);if(!course(v.courseId)?.published)return fail(400,'Select an available course');
 let a=s.put('applications',{...v,id:'IIOI-'+s.id().slice(0,10).toUpperCase(),status:'Pending',date:new Date().toISOString(),notes:''});
 s.emit('application_received',vars(a),'received-'+a.id);return {body:{id:a.id,status:a.status}};
 }
 if(action==='track'&&method==='POST'){let a=s.get('applications',String(b.id));if(!a||a.email.toLowerCase()!==String(b.email).toLowerCase())return fail(404,'Application not found');return {body:{id:a.id,status:a.status}}}
 if(!u)return fail(401,'Please sign in');
 if(action==='me'&&method==='GET'){
 let enrolled=s.db.prepare('SELECT course_id FROM enrollments WHERE user_id=?').all(u.id).map(r=>r.course_id);
 let completed=s.db.prepare('SELECT lecture_id FROM completions WHERE user_id=?').all(u.id).map(r=>r.lecture_id);
 let cs=s.all('courses').filter(c=>enrolled.includes(c.id));
 let ls=s.all('lectures').filter(l=>enrolled.includes(l.courseId)&&l.published);
 return {body:{user:s.safeUser(u),courses:cs,chapters:s.all('chapters').filter(c=>enrolled.includes(c.courseId)),lectures:ls,completed,notifications:s.all('deliveries').filter(d=>d.userId===u.id&&d.channel==='Website')}};
 }
 if(action==='complete'&&method==='POST'){
 let l=s.get('lectures',String(b.id));if(!l||!l.published||!s.db.prepare('SELECT 1 FROM enrollments WHERE user_id=? AND course_id=?').get(u.id,l.courseId))return fail(403,'Enrollment required');
 s.db.prepare('INSERT OR IGNORE INTO completions VALUES(?,?)').run(u.id,l.id);
 let ls=s.all('lectures').filter(x=>x.courseId===l.courseId&&x.published);
 if(ls.every(x=>s.db.prepare('SELECT 1 FROM completions WHERE user_id=? AND lecture_id=?').get(u.id,x.id)))s.emit('course_completed',{student_name:u.name,user_id:u.id,course_name:course(l.courseId)?.title,institute_name:'IIOI'},'complete-'+u.id+'-'+l.courseId);
 return {body:{ok:true}};
 }
 if(action==='resource'&&method==='GET'){
 let f=s.get('files',kind);if(!f)return fail(404,'File not found');
 let linked=s.all('lectures').filter(l=>l.material==='/api/resource/'+kind&&l.published);
 let enrolled=s.db.prepare('SELECT course_id FROM enrollments WHERE user_id=?').all(u.id).map(x=>x.course_id);
 if(!admin&&!linked.some(l=>enrolled.includes(l.courseId)))return fail(403,'Enrollment required');
 return {file:Buffer.from(f.data,'base64')};
 }
 if(action==='admin'&&kind==='uploads'&&method==='POST'&&admin){
 let v=z.object({data:z.string().max(2800000)}).parse(b), bytes=Buffer.from(v.data,'base64');
 if(bytes.length>2000000||bytes.subarray(0,5).toString()!=='%PDF-')return fail(400,'Upload a PDF under 2 MB');
 let f=s.put('files',{data:bytes.toString('base64')});return {body:{url:'/api/resource/'+f.id}};
 }
 if(action==='learn'&&method==='GET'){
 let l=s.get('lectures',kind);if(!l||!l.published||!s.db.prepare('SELECT 1 FROM enrollments WHERE user_id=? AND course_id=?').get(u.id,l.courseId))return fail(403,'Enrollment required');
 return {body:l};
 }
 if(action!=='admin'||!admin)return fail(403,'Administrator access required');
 if(action==='admin'&&kind==='chat-settings'&&admin){
 let defaults={id:'chat-settings',enabled:true,welcome:'Assalamu Alaikum! How can I help you with IIOI courses?',instructions:''};
 if(method==='GET')return {body:s.get('settings','chat-settings')||defaults};
 if(method==='POST'){
 let v=z.object({enabled:z.boolean(),welcome:z.string().min(1).max(300),instructions:z.string().max(1500)}).parse(b);
 return {body:s.put('settings',{...v,id:'chat-settings'})};
 }
 }

 if(method==='GET'&&!kind){
 let users=s.db.prepare('SELECT id,email,role,name,active FROM users WHERE role=?').all('student');
 return {body:{...Object.fromEntries(kinds.map(k=>[k,s.all(k)])),audit:s.all('audit'),students:users,enrollments:s.db.prepare('SELECT * FROM enrollments').all(),completions:s.db.prepare('SELECT * FROM completions').all()}};
 }
 if(method==='POST'&&kind==='applications'&&ident){
 let a=s.get(kind,ident);if(!a)return fail(404,'Not found');
 let v=z.object({status:z.enum(['Pending','Under Review','Approved','Rejected']),notes:z.string().max(2000).optional(),courseId:z.string().optional()}).parse(b);
 if(v.courseId&&!course(v.courseId))return fail(400,'Unknown course');
 let old=a.status;Object.assign(a,v);
 if(v.status==='Approved'&&old!=='Approved'){
 let x=s.user(a.email);if(!x){x=s.addUser(a.email,require('node:crypto').randomBytes(32).toString('hex'),'student',a.name);s.emit('account_created',vars({...a,userId:x.id}),'account-'+x.id)}
 a.userId=x.id;s.db.prepare('INSERT OR IGNORE INTO enrollments VALUES(?,?)').run(x.id,a.courseId);
 s.emit('admission_approved',vars(a),'approved-'+a.id);
 }
 if(v.status==='Rejected'&&old!=='Rejected')s.emit('admission_rejected',vars(a),'rejected-'+a.id);
 s.put(kind,a);return {body:a};
 }
 if(method==='POST'&&kind==='students'&&ident){
 let v=z.object({active:z.boolean().optional(),courseId:z.string().optional()}).parse(b);
 if(v.active!==undefined)s.db.prepare('UPDATE users SET active=? WHERE id=? AND role=?').run(+v.active,ident,'student');
 if(v.courseId){if(!course(v.courseId))return fail(400,'Unknown course');s.db.prepare('INSERT OR IGNORE INTO enrollments VALUES(?,?)').run(ident,v.courseId)}
 return {body:{ok:true}};
 }
 if(!['courses','chapters','lectures','teachers','templates','rules'].includes(kind))return fail(400,'Unsupported resource');
 if(method==='DELETE'&&ident){
 if(!s.get(kind,ident))return fail(404,'Not found');
 if(kind==='courses'||kind==='chapters'||kind==='lectures'){
 let lectures=kind==='lectures'?[s.get(kind,ident)]:s.all('lectures').filter(l=>kind==='courses'?l.courseId===ident:l.chapterId===ident);
 s.db.exec('BEGIN');
 try{
 for(let l of lectures){s.db.prepare('DELETE FROM completions WHERE lecture_id=?').run(l.id);s.del('lectures',l.id)}
 if(kind==='courses'){
 for(let c of s.all('chapters').filter(c=>c.courseId===ident))s.del('chapters',c.id);
 s.db.prepare('DELETE FROM enrollments WHERE course_id=?').run(ident);
 }
 s.del(kind,ident);s.db.exec('COMMIT');
 }catch(e){s.db.exec('ROLLBACK');throw e}
 }else{
 if(kind==='templates'&&s.all('rules').some(r=>r.templateId===ident))return fail(409,'Remove associated automation rules first');
 s.del(kind,ident);
 }
 return {body:{ok:true}};
 }
 if(method==='POST'||method==='PUT'){
 let existing=ident?s.get(kind,ident):null;if(ident&&!existing)return fail(404,'Not found');
 const shapes={
 courses:z.object({title:z.string().min(2).max(150),bn:z.string().max(150).optional(),category:z.enum(['Quran','Arabic','Other']),level:z.string().min(1),duration:z.string().min(1),fee:z.coerce.number().min(0),teacherId:z.string(),published:z.boolean(),banner:z.coerce.number().min(0).max(4),description:z.string().min(3),objectives:z.string(),syllabus:z.string(),schedule:z.string()}),
 chapters:z.object({courseId:z.string(),title:z.string().min(2),order:z.coerce.number().int()}),
 lectures:z.object({courseId:z.string(),chapterId:z.string(),title:z.string().min(2),order:z.coerce.number().int(),published:z.boolean(),video:z.string().regex(/^(https:\/\/|\/sample\.webm$)/),notes:z.string(),material:z.string().regex(/^(https:\/\/|\/study-notes\.txt$|\/api\/resource\/[a-f0-9]{24}$)/)}),
 teachers:z.object({name:z.string().min(2),qualification:z.string().min(2)}),
 templates:z.object({name:z.string().min(2),subject:z.string().min(1),body:z.string().min(1).max(5000),channel:z.enum(['Website','Email','WhatsApp','SMS']),enabled:z.boolean()}),
 rules:z.object({name:z.string().min(2),trigger:z.enum(['application_received','admission_approved','admission_rejected','account_created','lecture_published','course_announced','course_reminder','course_completed']),templateId:z.string(),channel:z.enum(['Website','Email','WhatsApp','SMS']),enabled:z.boolean()})
 };
 let v=shapes[kind].parse(b);
 if(v.courseId&&!course(v.courseId))return fail(400,'Unknown course');
 if(kind==='lectures'&&s.get('chapters',v.chapterId)?.courseId!==v.courseId)return fail(400,'Chapter must belong to course');
 if(kind==='rules'&&!s.get('templates',v.templateId))return fail(400,'Unknown template');
 let o=s.put(kind,{...existing,...v,...(ident?{id:ident}:{}),updated:new Date().toISOString()});
 if(kind==='lectures'&&o.published&&!existing?.published){let students=s.db.prepare('SELECT users.* FROM users JOIN enrollments ON users.id=enrollments.user_id WHERE course_id=?').all(o.courseId);for(let st of students)s.emit('lecture_published',{student_name:st.name,user_id:st.id,course_name:course(o.courseId)?.title,lecture_title:o.title,institute_name:'IIOI'},'lecture-'+o.id+'-'+st.id)}
 if(kind==='courses'&&o.published&&!existing?.published)s.emit('course_announced',{course_name:o.title,institute_name:'IIOI'},'course-'+o.id);
 return {body:o};
 }
 return fail(404,'Not found');
 }catch(e){if(e.name==='ZodError')return fail(400,e.issues.map(x=>x.path.join('.')+' '+x.message).join('; '));console.error('IIOI service failed',method,route,e);return fail(500,process.env.NODE_ENV==='development'&&e instanceof Error?'Development error: '+e.message:'Unable to process request')}
}
function auditedHandle(method,route,body,token){
 let result=handle(method,route,body,token);
 if(route.startsWith('admin/')&&method!=='GET'&&!result.status){
 let actor=s.auth(token);
 if(actor?.role==='admin')s.put('audit',{actor:actor.id,action:method,resource:route,date:new Date().toISOString()});
 }
 return result;
}
module.exports={handle:auditedHandle};
