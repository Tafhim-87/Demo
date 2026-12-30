const {getStore}=require('./data.cjs');
const {z}=require('zod');
const admission=z.object({name:z.string().trim().min(2).max(100),father:z.string().min(2).max(100),mother:z.string().min(2).max(100),email:z.email().max(254),mobile:z.string().regex(/^[+0-9 -]{10,18}$/),address:z.string().min(3).max(300),courseId:z.string().min(1),background:z.string().min(2).max(200),extra:z.string().max(1000).optional()});
const kinds=['courses','chapters','lectures','teachers','applications','templates','rules','deliveries'];
const fail=(status,message)=>({status,body:{error:message}});
async function handle(method,route,b,token){
 const s=await getStore();
 const u=await s.auth(token),admin=u?.role==='admin', [action,kind,ident]=route.split('/');
 const course=id=>s.get('courses',id);
 const vars=async a=>({student_name:a.name,student_email:a.email,course_name:(await course(a.courseId))?.title||'',application_id:a.id,student_id:a.userId||'',institute_name:'International Islamic Open Institute',user_id:a.userId||''});
 try{
 const demoEnabled=process.env.DEMO_MODE==='true'||(process.env.NODE_ENV!=='production'&&process.env.DEMO_MODE!=='false');
 if(action==='demo-login'&&method==='POST'){
  if(!demoEnabled)return fail(403,'Demo sign-in is disabled');
  const v=z.object({role:z.enum(['admin','student'])}).parse(b);
  const x=await s.user(v.role==='admin'?'admin@iioi.demo':'student@iioi.demo');
  if(!x||!x.active||x.role!==v.role)return fail(403,'Demo account unavailable');
  return {body:{user:s.safeUser(x)},token:await s.session(x)};
 }
 if(action==='login'&&method==='POST'){
  const v=z.object({email:z.email(),password:z.string().min(1).max(200),role:z.enum(['admin','student']).optional()}).parse(b);
  const x=await s.user(v.email);
  if(!x||!x.active||!s.verify(v.password,x.hash)||(v.role&&x.role!==v.role))return fail(401,'Invalid credentials for the selected account type');
  return {body:{user:s.safeUser(x)},token:await s.session(x)};
 }
 if(action==='register'&&method==='POST'){
  const v=z.object({email:z.email(),name:z.string().min(2).max(100),password:z.string().min(10).max(200)}).parse(b);
  if(await s.user(v.email))return fail(409,'Email already registered');
  const x=await s.addUser(v.email,v.password,'student',v.name);
  await s.emit('account_created',{student_name:x.name,user_id:x.id,institute_name:'IIOI'},'account-'+x.id);
  return {body:{user:s.safeUser(x)},token:await s.session(x)};
 }
 if(action==='logout'&&method==='POST'){if(token)await s.logout(token);return {body:{ok:true},clear:true}}
 if(action==='public'&&method==='GET')return {body:{courses:(await s.all('courses')).filter(c=>c.published),teachers:await s.all('teachers'),user:s.safeUser(u),demoEnabled}};
 if(action==='apply'&&method==='POST'){
  const v=admission.parse(b);if(!(await course(v.courseId))?.published)return fail(400,'Select an available course');
  const a=await s.put('applications',{...v,id:'IIOI-'+s.id().slice(0,10).toUpperCase(),status:'Pending',date:new Date().toISOString(),notes:''});
  await s.emit('application_received',await vars(a),'received-'+a.id);return {body:{id:a.id,status:a.status}};
 }
 if(action==='track'&&method==='POST'){
  const a=await s.get('applications',String(b.id));
  if(!a||a.email.toLowerCase()!==String(b.email).toLowerCase())return fail(404,'Application not found');
  return {body:{id:a.id,status:a.status}};
 }
 if(!u)return fail(401,'Please sign in');
 if(action==='me'&&method==='GET'){
  const enrolled=(await s.enrollments(u.id)).map(r=>r.course_id),completed=(await s.completions(u.id)).map(r=>r.lecture_id);
  return {body:{user:s.safeUser(u),courses:(await s.all('courses')).filter(c=>enrolled.includes(c.id)),chapters:(await s.all('chapters')).filter(c=>enrolled.includes(c.courseId)),lectures:(await s.all('lectures')).filter(l=>enrolled.includes(l.courseId)&&l.published),completed,notifications:(await s.all('deliveries')).filter(d=>d.userId===u.id&&d.channel==='Website')}};
 }
 if(action==='complete'&&method==='POST'){
  const l=await s.get('lectures',String(b.id)),enrolled=await s.enrollments(u.id);
  if(!l||!l.published||!enrolled.some(e=>e.course_id===l.courseId))return fail(403,'Enrollment required');
  await s.complete(u.id,l.id);
  const done=new Set((await s.completions(u.id)).map(c=>c.lecture_id));
  if((await s.all('lectures')).filter(x=>x.courseId===l.courseId&&x.published).every(x=>done.has(x.id)))
   await s.emit('course_completed',{student_name:u.name,user_id:u.id,course_name:(await course(l.courseId))?.title,institute_name:'IIOI'},'complete-'+u.id+'-'+l.courseId);
  return {body:{ok:true}};
 }
 if(action==='resource'&&method==='GET'){
  const f=await s.get('files',kind);if(!f)return fail(404,'File not found');
  const linked=(await s.all('lectures')).filter(l=>l.material==='/api/resource/'+kind&&l.published);
  const enrolled=(await s.enrollments(u.id)).map(x=>x.course_id);
  if(!admin&&!linked.some(l=>enrolled.includes(l.courseId)))return fail(403,'Enrollment required');
  return {file:Buffer.from(f.data,'base64')};
 }
 if(action==='admin'&&kind==='uploads'&&method==='POST'&&admin){
  const v=z.object({data:z.string().max(2800000)}).parse(b),bytes=Buffer.from(v.data,'base64');
  if(bytes.length>2000000||bytes.subarray(0,5).toString()!=='%PDF-')return fail(400,'Upload a PDF under 2 MB');
  const f=await s.put('files',{data:bytes.toString('base64')});return {body:{url:'/api/resource/'+f.id}};
 }
 if(action==='learn'&&method==='GET'){
  const l=await s.get('lectures',kind);
  if(!l||!l.published||!(await s.enrollments(u.id)).some(e=>e.course_id===l.courseId))return fail(403,'Enrollment required');
  return {body:l};
 }
 if(action!=='admin'||!admin)return fail(403,'Administrator access required');
 if(kind==='chat-settings'){
  const defaults={id:'chat-settings',enabled:true,welcome:'Assalamu Alaikum! How can I help you with IIOI courses?',instructions:''};
  if(method==='GET')return {body:await s.get('settings','chat-settings')||defaults};
  if(method==='POST'){
   const v=z.object({enabled:z.boolean(),welcome:z.string().min(1).max(300),instructions:z.string().max(1500)}).parse(b);
   return {body:await s.put('settings',{...v,id:'chat-settings'})};
  }
 }
 if(method==='GET'&&!kind){
  return {body:{...Object.fromEntries(await Promise.all(kinds.map(async k=>[k,await s.all(k)]))),audit:await s.all('audit'),students:await s.students(),enrollments:await s.enrollments(),completions:await s.completions()}};
 }
 if(method==='POST'&&kind==='applications'&&ident){
  const a=await s.get(kind,ident);if(!a)return fail(404,'Not found');
  const v=z.object({status:z.enum(['Pending','Under Review','Approved','Rejected']),notes:z.string().max(2000).optional(),courseId:z.string().optional()}).parse(b);
  if(v.courseId&&!await course(v.courseId))return fail(400,'Unknown course');
  const old=a.status;Object.assign(a,v);
  if(v.status==='Approved'&&old!=='Approved'){
   let x=await s.user(a.email);
   if(!x){x=await s.addUser(a.email,require('node:crypto').randomBytes(32).toString('hex'),'student',a.name);await s.emit('account_created',await vars({...a,userId:x.id}),'account-'+x.id)}
   a.userId=x.id;await s.enroll(x.id,a.courseId);await s.emit('admission_approved',await vars(a),'approved-'+a.id);
  }
  if(v.status==='Rejected'&&old!=='Rejected')await s.emit('admission_rejected',await vars(a),'rejected-'+a.id);
  await s.put(kind,a);return {body:a};
 }
 if(method==='POST'&&kind==='students'&&ident){
  const v=z.object({active:z.boolean().optional(),courseId:z.string().optional()}).parse(b);
  if(v.courseId&&!await course(v.courseId))return fail(400,'Unknown course');
  if(v.active!==undefined)await s.setActive(ident,v.active);
  if(v.courseId)await s.enroll(ident,v.courseId);
  return {body:{ok:true}};
 }
 if(!['courses','chapters','lectures','teachers','templates','rules'].includes(kind))return fail(400,'Unsupported resource');
 if(method==='DELETE'&&ident){
  if(!await s.get(kind,ident))return fail(404,'Not found');
  if(['courses','chapters','lectures'].includes(kind)){
   const ls=kind==='lectures'?[await s.get(kind,ident)]:(await s.all('lectures')).filter(l=>kind==='courses'?l.courseId===ident:l.chapterId===ident);
   for(const l of ls){await s.removeCompletions(l.id);await s.del('lectures',l.id)}
   if(kind==='courses'){
    for(const c of (await s.all('chapters')).filter(c=>c.courseId===ident))await s.del('chapters',c.id);
    await s.removeEnrollments(ident);
   }
   await s.del(kind,ident);
  }else{
   if(kind==='templates'&&(await s.all('rules')).some(r=>r.templateId===ident))return fail(409,'Remove associated automation rules first');
   await s.del(kind,ident);
  }
  return {body:{ok:true}};
 }
 if(method==='POST'||method==='PUT'){
  const existing=ident?await s.get(kind,ident):null;if(ident&&!existing)return fail(404,'Not found');
  const shapes={
   courses:z.object({title:z.string().min(2).max(150),bn:z.string().max(150).optional(),category:z.enum(['Quran','Arabic','Other']),level:z.string().min(1),duration:z.string().min(1),fee:z.coerce.number().min(0),teacherId:z.string(),published:z.boolean(),banner:z.coerce.number().min(0).max(4),description:z.string().min(3),objectives:z.string(),syllabus:z.string(),schedule:z.string()}),
   chapters:z.object({courseId:z.string(),title:z.string().min(2),order:z.coerce.number().int()}),
   lectures:z.object({courseId:z.string(),chapterId:z.string(),title:z.string().min(2),order:z.coerce.number().int(),published:z.boolean(),video:z.string().regex(/^(https:\/\/|\/sample\.webm$)/),notes:z.string(),material:z.string().regex(/^(https:\/\/|\/study-notes\.txt$|\/api\/resource\/[a-f0-9]{24}$)/)}),
   teachers:z.object({name:z.string().min(2),qualification:z.string().min(2)}),
   templates:z.object({name:z.string().min(2),subject:z.string().min(1),body:z.string().min(1).max(5000),channel:z.enum(['Website','Email','WhatsApp','SMS']),enabled:z.boolean()}),
   rules:z.object({name:z.string().min(2),trigger:z.enum(['application_received','admission_approved','admission_rejected','account_created','lecture_published','course_announced','course_reminder','course_completed']),templateId:z.string(),channel:z.enum(['Website','Email','WhatsApp','SMS']),enabled:z.boolean()})
  };
  const v=shapes[kind].parse(b);
  if(v.courseId&&!await course(v.courseId))return fail(400,'Unknown course');
  if(kind==='lectures'&&(await s.get('chapters',v.chapterId))?.courseId!==v.courseId)return fail(400,'Chapter must belong to course');
  if(kind==='rules'&&!await s.get('templates',v.templateId))return fail(400,'Unknown template');
  const o=await s.put(kind,{...existing,...v,...(ident?{id:ident}:{}),updated:new Date().toISOString()});
  if(kind==='lectures'&&o.published&&!existing?.published){
   for(const st of await s.studentsForCourse(o.courseId))await s.emit('lecture_published',{student_name:st.name,user_id:st.id,course_name:(await course(o.courseId))?.title,lecture_title:o.title,institute_name:'IIOI'},'lecture-'+o.id+'-'+st.id);
  }
  if(kind==='courses'&&o.published&&!existing?.published)await s.emit('course_announced',{course_name:o.title,institute_name:'IIOI'},'course-'+o.id);
  return {body:o};
 }
 return fail(404,'Not found');
 }catch(e){
  if(e.name==='ZodError')return fail(400,e.issues.map(x=>x.path.join('.')+' '+x.message).join('; '));
  console.error('IIOI service failed',method,route,e);
  return fail(500,process.env.NODE_ENV==='development'&&e instanceof Error?'Development error: '+e.message:'Unable to process request');
 }
}
async function auditedHandle(method,route,body,token){
 const result=await handle(method,route,body,token);
 if(route.startsWith('admin/')&&method!=='GET'&&!result.status){
  const s=await getStore(),actor=await s.auth(token);
  if(actor?.role==='admin')await s.put('audit',{actor:actor.id,action:method,resource:route,date:new Date().toISOString()});
 }
 return result;
}
module.exports={handle:auditedHandle};
