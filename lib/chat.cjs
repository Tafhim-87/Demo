const {getStore}=require('./data.cjs');
const {z}=require('zod');
const defaults={id:'chat-settings',enabled:true,welcome:'Assalamu Alaikum! How can I help you with IIOI courses?',instructions:''};
const settings=async()=>{const s=await getStore();return await s.get('settings','chat-settings')||defaults};
const schema=z.object({mode:z.enum(['public','admin']).default('public'),messages:z.array(z.object({role:z.enum(['user','assistant']),content:z.string().min(1).max(2000)})).min(1).max(12)});
function demoReply(messages,mode,courses){
 const q=messages.at(-1).content.toLowerCase();
 const bn=/[\u0980-\u09ff]/.test(q);
 if(mode==='admin'){
  let topic=q.includes('reject')?'admission decision':q.includes('lecture')?'new lecture':q.includes('remind')?'course reminder':q.includes('complet')?'course completion':'admission confirmation';
  return 'Assalamu Alaikum {{student_name}}, your '+topic+' for {{course_name}} is ready. Please visit your IIOI dashboard for details. — {{institute_name}}';
 }
 if(/admi|apply|enrol|ভর্তি|আবেদন/.test(q))return bn?'ভর্তির জন্য কোর্স নির্বাচন করে আবেদন ফর্ম পূরণ করুন। আবেদন নম্বর দিয়ে স্ট্যাটাস দেখুন।':'Choose a course and complete the admission form at /admission. Use /track with your application ID and email to check its status.';
 if(/fee|cost|price|ফি|টাকা/.test(q))return courses.map(c=>c.title+' — ৳'+c.fee).join('\n')||'No courses are currently published.';
 if(/course|quran|arabic|কোর্স|কুরআন|আরবি/.test(q))return courses.map(c=>c.title+' · '+c.duration).join('\n')||'No courses are currently published.';
 if(/login|record|class|লগইন|ক্লাস/.test(q))return bn?'লগইন করে ড্যাশবোর্ডে আপনার অনুমোদিত কোর্সের রেকর্ডেড ক্লাস দেখুন।':'Sign in at /login to access approved courses and recorded lessons in your dashboard.';
 return bn?'আমি কোর্স, ভর্তি ও লগইন সম্পর্কে সাহায্য করতে পারি। কোনটি জানতে চান?':'I can help with courses, admissions and student login. What would you like to know?';
}
async function reply(body,token){
 const s=await getStore(),v=schema.parse(body),cfg=await settings();
 if(v.mode==='admin'&&(await s.auth(token))?.role!=='admin')return {status:403,error:'Administrator access required'};
 if(v.mode==='public'&&!cfg.enabled)return {status:403,error:'Chat is currently unavailable'};
 if(v.messages.at(-1).role!=='user')return {status:400,error:'Last message must be from the user'};
 const courses=(await s.all('courses')).filter(c=>c.published).map(({title,fee,duration,category})=>({title,fee,duration,category}));
 const key=process.env.OPENAI_API_KEY;
 if(!key)return {reply:demoReply(v.messages,v.mode,courses),provider:'demo'};
 const instructions=[
  'You are the International Islamic Open Institute '+(v.mode==='admin'?'message drafting assistant. Draft concise notification text using placeholders such as {{student_name}}, {{course_name}} and {{institute_name}}. Never send messages or claim to have sent them.':'public learning assistant. Answer in the language used by the visitor, Bengali or English. Help with courses, admissions and login. Use only the supplied facts for institute claims. Admissions are at /admission, tracking at /track and login at /login. Do not invent contact details or promise approval.'),
  'Published courses: '+JSON.stringify(courses),
  v.mode==='public'?cfg.instructions:''
 ].join('\n');
 const res=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4o-mini',instructions,input:v.messages,store:false,max_output_tokens:600}),signal:AbortSignal.timeout(20000)});
 if(!res.ok)return {status:503,error:'AI service is unavailable. Please try again later.'};
 const data=await res.json();
 const text=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').trim();
 if(!text)return {status:503,error:'AI service returned no text. Please try again.'};
 return {reply:text,provider:'openai'};
}
module.exports={reply,settings};
