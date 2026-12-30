'use client';
import React,{useEffect,useRef} from 'react';
import Lenis from 'lenis';

/** Progressive enhancement for the public homepage. Content stays visible without JS. */
export default function MotionEffects({children}:{children:React.ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=root.current;if(!el)return;
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  let cleanup=()=>{};
  function setup(){
   cleanup();
   if(!el||preference.matches)return;
   const hero=el.querySelector<HTMLElement>('.hero');

   // Lenis: inertia smooth scrolling on the native scroll position, so
   // scroll listeners, IntersectionObserver and CSS scroll timelines keep working.
   // Nested scrollers opt out with [data-lenis-prevent] (e.g. chat messages).
   let lenis:Lenis|undefined;
   try{lenis=new Lenis({lerp:0.09,smoothWheel:true,anchors:true,autoRaf:true});}
   catch{lenis=undefined;}
   el.classList.add('motionEnabled');

   const revealSet=new Set<HTMLElement>(),drawSet=new Set<HTMLElement>();
   let observer:IntersectionObserver|undefined;
   if('IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{
     for(const entry of entries)if(entry.isIntersecting){
      const t=entry.target as HTMLElement;
      if(t.classList.contains('svgScrollDraw')){t.classList.remove('svgDrawPending');t.classList.add('svgDrawVisible');}
      else t.classList.add('motionVisible');
      observer?.unobserve(entry.target);
     }
    },{threshold:0.08,rootMargin:'0px 0px -24px 0px'});
   }
   const scan=()=>{
    el.querySelectorAll<HTMLElement>('.block, .stat, .courseCard, .faculty .featureBox, details').forEach((target,i)=>{
     if(revealSet.has(target))return;revealSet.add(target);
     // Avoid hiding anything already in view when the page loads or content streams in.
     const rect=target.getBoundingClientRect();
     if(rect.top<window.innerHeight&&rect.bottom>0)return;
     target.style.setProperty('--reveal-delay',Math.min(i%3,2)*65+'ms');
     target.classList.add('motionReveal');observer?.observe(target);
    });
    el.querySelectorAll<HTMLElement>('.svgScrollDraw').forEach(target=>{
     if(drawSet.has(target))return;drawSet.add(target);
     const rect=target.getBoundingClientRect();
     if(rect.top<window.innerHeight&&rect.bottom>0){target.classList.add('svgDrawVisible');return;}
     target.classList.add('svgDrawPending');observer?.observe(target);
    });
   };
   scan();
   // Courses/teachers arrive via fetch after mount: register new nodes as they appear.
   const mutation=new MutationObserver(()=>scan());
   mutation.observe(el,{childList:true,subtree:true});

   let frame=0;
   const update=()=>{
    frame=0;
    if(hero){
     const rect=hero.getBoundingClientRect();
     const progress=Math.max(0,Math.min(1,-rect.top/Math.max(rect.height,1)));
     hero.style.setProperty('--scrub-y',progress*52+'px');
     hero.style.setProperty('--scrub-rotate',progress*4+'deg');
     hero.style.setProperty('--scrub-scale',String(1-progress*.045));
     hero.style.setProperty('--pattern-x',progress*35+'px');
    }
    const total=document.documentElement.scrollHeight-window.innerHeight;
    el.style.setProperty('--page-progress',String(total>0?Math.min(1,window.scrollY/total):0));
   };
   const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
   update();window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);

   // Pointer parallax: layered SVG groups drift at different depths (--mx/--my on <hero>).
   let px=0,py=0,cx=0,cy=0,pFrame=0;
   const renderParallax=()=>{
    cx+=(px-cx)*0.06;cy+=(py-cy)*0.06;
    hero?.style.setProperty('--mx',String(cx.toFixed(3)));
    hero?.style.setProperty('--my',String(cy.toFixed(3)));
    if(Math.abs(px-cx)>0.001||Math.abs(py-cy)>0.001)pFrame=requestAnimationFrame(renderParallax);
    else pFrame=0;
   };
   const onPointer=(e:PointerEvent)=>{
    if(!hero)return;
    const r=hero.getBoundingClientRect();
    px=Math.max(-1,Math.min(1,((e.clientX-r.left)/r.width-0.5)*2));
    py=Math.max(-1,Math.min(1,((e.clientY-r.top)/r.height-0.5)*2));
    if(!pFrame)pFrame=requestAnimationFrame(renderParallax);
   };
   const finePointer=window.matchMedia('(pointer: fine)').matches;
   if(finePointer&&hero)hero.addEventListener('pointermove',onPointer,{passive:true});

   cleanup=()=>{
    lenis?.destroy();
    observer?.disconnect();mutation.disconnect();
    if(frame)cancelAnimationFrame(frame);
    if(pFrame)cancelAnimationFrame(pFrame);
    hero?.removeEventListener('pointermove',onPointer);
    window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);
    el.classList.remove('motionEnabled');
    revealSet.forEach(t=>{t.classList.remove('motionReveal','motionVisible');t.style.removeProperty('--reveal-delay')});
    drawSet.forEach(t=>t.classList.remove('svgDrawPending','svgDrawVisible'));
    hero?.style.removeProperty('--scrub-y');hero?.style.removeProperty('--scrub-rotate');hero?.style.removeProperty('--scrub-scale');hero?.style.removeProperty('--pattern-x');
    hero?.style.removeProperty('--mx');hero?.style.removeProperty('--my');
    el.style.removeProperty('--page-progress');
   };
  }
  setup();preference.addEventListener('change',setup);
  return()=>{cleanup();preference.removeEventListener('change',setup)};
 },[]);
 return <div className="motionHome" ref={root}><div className="scrollProgress" aria-hidden="true"/>{children}</div>;
}
