'use client';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createWormhole } from './Wormhole';
import { projects } from './projects';

gsap.registerPlugin(ScrollTrigger);
export default function Portfolio() {
  const canvas=useRef<HTMLDivElement>(null);
  const loader=useRef<HTMLDivElement>(null);
  const lenisRef=useRef<Lenis|null>(null);
  const dialogRef=useRef<HTMLDialogElement>(null);
  const [count,setCount]=useState(0);
  const [loaded,setLoaded]=useState(false);
  const [error,setError]=useState(false);
  const [progress,setProgress]=useState(0);
  const [details,setDetails]=useState<number|null>(null);
  const [menu,setMenu]=useState(false);
  useEffect(()=>{
    let alive=true;
    const lenis=new Lenis({duration:1.35,smoothWheel:true});lenis.stop();lenisRef.current=lenis;
    const state={progress:0};
    const trigger=ScrollTrigger.create({trigger:'.scroll-track',start:'top top',end:'bottom bottom',onUpdate:self=>{state.progress=self.progress*4;setProgress(state.progress);}});
    lenis.on('scroll',ScrollTrigger.update);
    const counter={value:0};
    const initial=gsap.to(counter,{value:85,duration:2.4,ease:'power2.out',onUpdate:()=>setCount(Math.floor(counter.value))});
    let scene:ReturnType<typeof createWormhole>|undefined;
    const finish=()=>{
      if(!alive)return; initial.kill();
      gsap.to(counter,{value:100,duration:.7,ease:'power1.inOut',onUpdate:()=>setCount(Math.floor(counter.value)),onComplete:()=>{
        if(!alive)return;
        gsap.to(loader.current,{yPercent:-100,duration:1.2,delay:.25,ease:'power4.inOut',onComplete:()=>{if(alive){setLoaded(true);lenis.start();}}});
      }});
    };
    try {scene=createWormhole(canvas.current!,setDetails);scene.ready.then(()=>document.fonts.ready).then(finish).catch(()=>{if(alive)setError(true);finish();});}
    catch {setError(true);finish();}
    const tick=(time:number)=>{lenis.raf(time*1000);scene?.render(state.progress,time);};
    gsap.ticker.add(tick);
    return ()=>{alive=false;initial.kill();gsap.killTweensOf(counter);gsap.killTweensOf(loader.current);gsap.ticker.remove(tick);trigger.kill();lenis.destroy();scene?.dispose();};
  },[]);
  useEffect(()=>{
    const dialog=dialogRef.current;
    if(details!==null){dialog?.showModal();lenisRef.current?.stop();}else{dialog?.close();if(loaded)lenisRef.current?.start();}
  },[details,loaded]);
  const jump=(value:number)=>{setMenu(false);lenisRef.current?.scrollTo((document.documentElement.scrollHeight-window.innerHeight)*value/4,{duration:2.3});};
  const active=progress>.67&&progress<1.39?0:progress>1.67&&progress<2.39?1:progress>2.67&&progress<3.39?2:-1;
  const heroOpacity=Math.max(0,1-progress/.47);
  const footerOpacity=Math.max(0,Math.min(1,(progress-3.65)/.25));
  return <main>
    <div ref={canvas} className="universe" aria-hidden="true" />
    <div className="vignette" aria-hidden="true" />
    {!loaded&&<div className="preloader" ref={loader} role="status" aria-label={`Loading portfolio ${count} percent`}><span className="wordmark">dgk<span className="period">.</span></span><div className="loading-number">{String(count).padStart(3,'0')}<span>%</span></div><div className="loading-bottom"><span>ENTERING THE EXPERIENCE</span><span>PLEASE HOLD</span></div><div className="loading-line" style={{transform:`scaleX(${count/100})`}} /></div>}
    <header className={loaded?'header ready':'header'}><button className="wordmark" onClick={()=>jump(0)} aria-label="dgk home">dgk<span className="period">.</span></button><span className="header-caption">INDEPENDENT DEVELOPER</span><button className="menu-toggle" onClick={()=>setMenu(!menu)} aria-expanded={menu}> {menu?'Close':'Index'} <span className={menu?'menu-icon open':'menu-icon'}><i/><i/></span></button></header>
    {menu&&<nav className="index-panel" aria-label="Project index"><button onClick={()=>jump(0)}>Introduction</button>{projects.map((p,i)=><button key={p.name} onClick={()=>jump(i+1.12)}>{p.name}<span>{p.category.split(' · ')[0]}</span></button>)}<button onClick={()=>jump(4)}>Get in touch</button></nav>}
    <section className="hero" style={{opacity:heroOpacity,visibility:heroOpacity===0?'hidden':'visible'}} aria-label="Introduction"><div className="hero-kicker"><span className="small-cross">+</span> SELECTED WORK / DGK</div><h1>Independent<br/><span>by design.</span></h1><div className="hero-bottom"><p>I build digital things.<br/>Come a little closer.</p><button onClick={()=>jump(1.12)} className="enter-button">Scroll to explore <span className="scroll-glyph"/></button></div><span className="hero-side">THOUGHTFULLY MADE. FREELY EXPLORED.</span></section>
    <div className="project-stage" aria-live="polite">
      {projects.map((p,i)=><section key={p.name} className={`project-overlay ${active===i?'active':''}`} aria-hidden={active!==i} inert={active!==i}>
        <a className="visit-tile" href={p.url} target="_blank" rel="noopener noreferrer">Redirect to website <span>↗</span></a>
        <div className="project-heading"><span className="eyebrow">{p.category}</span><h2>{p.name}</h2></div>
        <div className="project-bottom"><p>{p.note}</p><button className="detail-button" onClick={()=>setDetails(i)}>About this project <span>+</span></button></div>
      </section>)}
    </div>
    <section className="footer-scene" style={{opacity:footerOpacity,visibility:footerOpacity>0?'visible':'hidden'}} aria-label="Contact">
      <div className="footer-orbit" aria-hidden="true"/><span className="eyebrow">THE NEXT THING STARTS WITH A CONVERSATION</span><h2>Make something<br/><em>worth exploring.</em></h2><a className="email" href="mailto:dgkbusiness1503@gmail.com">dgkbusiness1503@gmail.com</a><div className="footer-links"><a href="https://github.com/dgk1503/" target="_blank" rel="noopener noreferrer">GitHub</a><button onClick={()=>jump(0)}>Back to the beginning</button></div><footer><span>© {new Date().getFullYear()} dgk</span><p>“Stay curious. Keep making.”</p><span>DESIGNED TO BE EXPLORED</span></footer>
    </section>
    <div className="journey-bar"><span>{progress<.65?'SCROLL TO DIVE IN':progress>3.6?'YOU’VE ARRIVED':active>=0?projects[active].name.toUpperCase():'KEEP EXPLORING'}</span><div className="journey-segments">{projects.map((p,i)=><button key={p.name} aria-label={`Go to ${p.name}`} onClick={()=>jump(i+1.12)} className={active===i?'current':''}><span/></button>)}</div><span>{Math.round(progress*25).toString().padStart(2,'0')} / 100</span></div>
    {error&&<div className="render-error">The 3D experience could not fully load. <button onClick={()=>window.location.reload()}>Retry</button><nav>{projects.map(p=><a key={p.name} href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>)}</nav></div>}
    <div className="scroll-track" aria-hidden="true" />
    <dialog ref={dialogRef} onCancel={()=>setDetails(null)} onClick={e=>{if(e.target===dialogRef.current)setDetails(null);}}><div className="details-inner">{details!==null&&<><button className="close-details" onClick={()=>setDetails(null)} autoFocus aria-label="Close project details">Close ×</button><span className="eyebrow">{projects[details].category}</span><h2>{projects[details].name}</h2><img src={projects[details].image} alt={`${projects[details].name} homepage`} /><p>{projects[details].description}</p><a href={projects[details].url} target="_blank" rel="noopener noreferrer">Visit website ↗</a></>}</div></dialog>
  </main>;
}
