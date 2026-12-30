'use client';
import React,{useEffect,useRef,useState} from 'react';
import {MessageCircle,Send,X,Sparkles,Copy} from 'lucide-react';
type Message={role:'user'|'assistant',content:string};
type Config={enabled:boolean,welcome:string,provider:'openai'|'demo'};
async function request(path:string,method='GET',body?:unknown){
 const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 const raw=await res.text();let data:any;
 try{data=JSON.parse(raw)}catch{throw Error('Invalid server response')}
 if(!res.ok)throw Error(data.error||'Request failed');
 return data;
}
export default function ChatAssistant({mode,onUse}:{mode:'public'|'admin',onUse?:(text:string)=>void}){
 const [config,C]=useState<Config|null>(null),[open,O]=useState(mode==='admin'),[messages,M]=useState<Message[]>([]),[draft,D]=useState(''),[busy,B]=useState(false),[error,E]=useState('');
 const end=useRef<HTMLDivElement>(null), list=useRef<HTMLDivElement>(null);
 useEffect(()=>{request('chat').then(C).catch(()=>C(null))},[]);
 useEffect(()=>{if(open&&list.current)list.current.scrollTop=list.current.scrollHeight},[messages,busy,open]);
 async function send(text=draft){
  text=text.trim();if(!text||busy)return;
  const next:Message[]=[...messages,{role:'user',content:text}];M(next);D('');B(true);E('');
  try{
   let r=await request('chat','POST',{mode,messages:next.slice(-12)});
   M([...next,{role:'assistant',content:r.reply}]);
  }catch(e:any){E(e.message);D(text);M(messages)}
  finally{B(false)}
 }
 if(!config||mode==='public'&&!config.enabled)return null;
 const panel=<section className={'chatPanel '+(mode==='public'?'floating':'')} aria-label="IIOI chatbot">
  <div className="chatHeader"><span className="chatIcon"><Sparkles size={20}/></span><div><b>{mode==='admin'?'Message drafting assistant':'IIOI Learning Assistant'}</b><small>{config.provider==='openai'?'AI assistant':'Local demo assistant'}</small></div>{mode==='public'&&<button className="chatClose" onClick={()=>O(false)} aria-label="Close chat"><X size={18}/></button>}</div>
  <div ref={list} className="chatMessages" data-lenis-prevent aria-live="polite">
   <div className="bubble assistant">{mode==='admin'?'Describe the notification you want to draft. Review it before saving a template.':config.welcome}</div>
   {messages.map((m,i)=><div key={i} className={'bubble '+m.role}>{m.content}{m.role==='assistant'&&mode==='admin'&&onUse&&<button onClick={()=>onUse(m.content)}>Use in template</button>}</div>)}
   {!messages.length&&<div className="suggestions">{(mode==='admin'?['Draft admission approval','Draft a course reminder']:['What courses are available?','How do I apply?','কোর্স ফি কত?']).map(x=><button key={x} onClick={()=>send(x)}>{x}</button>)}</div>}
   {busy&&<div className="bubble assistant">Thinking…</div>}<div ref={end}/>
  </div>
  {error&&<p className="chatError" role="alert">{error}</p>}
  <form className="chatInput" onSubmit={e=>{e.preventDefault();send()}}><input value={draft} onChange={e=>D(e.target.value)} placeholder={mode==='admin'?'Describe a message…':'Ask about IIOI…'} maxLength={2000} aria-label="Chat message"/><button className="primary" disabled={busy||!draft.trim()} aria-label="Send message"><Send size={17}/></button></form>
  <small className="chatNote">{config.provider==='openai'?'Messages are sent to OpenAI. Avoid sharing sensitive information.':'Demo mode · Pattern-based replies'}</small>
 </section>;
 if(mode==='admin')return panel;
 return <div className="chatLauncher">{open&&panel}<button className="chatToggle" onClick={()=>O(!open)} aria-label={open?'Close chatbot':'Open IIOI chatbot'}>{open?<X size={23}/>:<><MessageCircle size={23}/> Ask IIOI</>}</button></div>
}
export function ChatSettings(){
 const [form,F]=useState({enabled:true,welcome:'',instructions:''}),[status,S]=useState(''),[loaded,L]=useState(false);
 useEffect(()=>{request('admin/chat-settings').then(x=>{F(x);L(true)}).catch(e=>S(e.message))},[]);
 async function save(e:React.FormEvent){e.preventDefault();try{await request('admin/chat-settings','POST',form);S('Chat settings saved')}catch(e:any){S(e.message)}}
 if(!loaded)return status?<p>{status}</p>:<div role="status" aria-busy="true" aria-label="Loading settings"><span className="skel skelLine" style={{width:'72%'}}/><span className="skel skelLine" style={{width:'55%'}}/><span className="skel skelBtn" style={{width:140,marginTop:10}}/></div>;
 return <form onSubmit={save}><label><input type="checkbox" checked={form.enabled} onChange={e=>F({...form,enabled:e.target.checked})}/> Enable public chatbot</label><label>Welcome message<input required maxLength={300} value={form.welcome} onChange={e=>F({...form,welcome:e.target.value})}/></label><label>Additional guidance<textarea maxLength={1500} value={form.instructions} onChange={e=>F({...form,instructions:e.target.value})}/></label><button className="primary">Save settings</button>{status&&<p role="status">{status}</p>}</form>
}
