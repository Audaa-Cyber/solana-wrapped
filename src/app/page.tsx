"use client";
import {useEffect,useMemo,useRef,useState,type FormEvent,type TouchEvent} from "react";
import {ArrowLeft,ArrowRight,Check,X} from "lucide-react";
import {getCachedResult,saveCachedResult,CACHE_TTL_MS} from "../lib/cache";
import type {WrappedResult} from "../lib/types";

const MONTHS=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
type Row={name:string;value:string};
type Slide={id:string;eyebrow:string;kicker:string;headline:string;sub:string;bg:string;fg:string;accent:string;kind?:"intro"|"value"|"bars"|"ranks"|"dates"|"summary";value?:string;label?:string;rows?:Row[];bars?:number[];note?:string};
const short=(s:string)=>s.length>16?s.slice(0,6)+"…"+s.slice(-6):s;
const date=(s:string|null)=>s?new Date(s).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}):"—";
function makeSlides(d:WrappedResult):Slide[]{
 const paper="#f4efe6",ink="#121212",green="#39ff14",indigo="#1c1160",violet="#4a2fd0",night="#0d0a1f",has=d.transactionCount>0;
 const a:Slide[]=[{id:"intro",eyebrow:"SOLANA WRAPPED / 2026",kicker:"YOUR YEAR ON SOLANA",headline:"A year in motion.",sub:short(d.address),bg:indigo,fg:paper,accent:green,kind:"intro",label:"YOUR WALLET"}];
 if(has)a.push({id:"transactions",eyebrow:"01 / THE YEAR IN NUMBERS",kicker:"YOU MADE MOVES.",headline:d.transactionCount.toLocaleString(),sub:"Transactions recorded on Solana in 2026.",bg:paper,fg:ink,accent:violet,kind:"value",value:d.transactionCount.toLocaleString(),label:"TRANSACTIONS"});
 if(d.activeDays>0)a.push({id:"days",eyebrow:"02 / SHOWING UP",kicker:"CONSISTENCY LOOKS GOOD ON YOU.",headline:d.activeDays.toLocaleString(),sub:"Different days. Different moves. You kept showing up.",bg:indigo,fg:paper,accent:green,kind:"value",value:d.activeDays.toLocaleString(),label:"ACTIVE DAYS"});
 if(d.monthlyActivity.length===12&&d.monthlyActivity.some(x=>x>0))a.push({id:"months",eyebrow:"03 / YOUR YEAR IN MOTION",kicker:"SOME MONTHS WERE BUSIER.",headline:(d.busiestMonth||"YOUR ACTIVITY").toUpperCase(),sub:d.busiestMonth?"That was your busiest month on-chain.":"Your recorded activity, month by month.",bg:green,fg:ink,accent:violet,kind:"bars",bars:d.monthlyActivity,label:"TRANSACTIONS BY MONTH"});
 if(d.topActivityTypes.length){const rpc=/rpc/i.test(d.source);a.push({id:"types",eyebrow:"04 / YOUR ON-CHAIN HABITS",kicker:rpc?"PROGRAMS YOU INTERACTED WITH.":"YOU HAD YOUR GO-TO MOVES.",headline:rpc?"Your regular programs.":"Your transaction mix.",sub:rpc?"Most frequently invoked programs in the available RPC history.":"Transaction types that appeared most in your available history.",bg:violet,fg:paper,accent:green,kind:"ranks",rows:d.topActivityTypes.slice(0,5).map(x=>({name:x.name.replaceAll("_"," ").toLowerCase(),value:x.count.toLocaleString()}))});}
 if(d.frequentWallets.length)a.push({id:"circle",eyebrow:"05 / YOUR INNER CIRCLE",kicker:"YOU HAD YOUR REGULARS.",headline:"Familiar faces.",sub:"The wallets you interacted with most often in enhanced transaction history.",bg:indigo,fg:paper,accent:green,kind:"ranks",rows:d.frequentWallets.slice(0,5).map(x=>({name:short(x.address),value:x.interactions.toLocaleString()+" interactions"}))});
 if(d.totalFeesSol>0)a.push({id:"fees",eyebrow:"06 / THE NETWORK TAB",kicker:"EVERY MOVE HAS A NETWORK FEE.",headline:d.totalFeesSol.toFixed(6),sub:"SOL paid in transaction fees across the activity included in this Wrapped.",bg:paper,fg:ink,accent:violet,kind:"value",value:d.totalFeesSol.toFixed(6),label:"SOL IN NETWORK FEES"});
 if(d.firstActivity||d.lastActivity)a.push({id:"timeline",eyebrow:"07 / FROM FIRST TO LATEST",kicker:"YOUR YEAR HAD A STARTING POINT.",headline:"The timeline.",sub:"The first and latest activity dates visible in the available 2026 history.",bg:night,fg:paper,accent:green,kind:"dates",rows:[{name:"FIRST ACTIVITY",value:date(d.firstActivity)},{name:"LATEST ACTIVITY",value:date(d.lastActivity)}]});
 a.push({id:"summary",eyebrow:"08 / YOUR SOLANA WRAPPED",kicker:"THAT WAS YOUR 2026.",headline:has?"You were on-chain.":"A quiet year on-chain.",sub:has?"Your year, told by the activity your wallet actually recorded.":"No transactions were found in the available 2026 history for this wallet.",bg:green,fg:ink,accent:violet,kind:"summary",rows:[...(has?[{name:"TRANSACTIONS",value:d.transactionCount.toLocaleString()}]:[]),...(d.activeDays>0?[{name:"ACTIVE DAYS",value:d.activeDays.toLocaleString()}]:[]),...(d.busiestMonth?[{name:"BUSIEST MONTH",value:d.busiestMonth}]:[])],note:d.truncated?"PARTIAL HISTORY · SCAN LIMIT REACHED":d.source});
 return a;
}
const examples:Slide[]=[
 {id:"ex1",eyebrow:"SOLANA WRAPPED / EXAMPLE",kicker:"YOUR YEAR ON SOLANA",headline:"A year in motion.",sub:"A preview of the story format. No wallet metrics are shown.",bg:"#1c1160",fg:"#f4efe6",accent:"#39ff14",kind:"intro",label:"STORY PREVIEW"},
 {id:"ex2",eyebrow:"THE YEAR IN NUMBERS",kicker:"YOUR ON-CHAIN ACTIVITY.",headline:"Your transactions.",sub:"Your real transaction total appears here after your wallet is analyzed.",bg:"#f4efe6",fg:"#121212",accent:"#4a2fd0",kind:"value",value:"—",label:"TRANSACTIONS"},
 {id:"ex3",eyebrow:"YOUR INNER CIRCLE",kicker:"THE WALLETS YOU CROSSED PATHS WITH.",headline:"Familiar faces.",sub:"Counterparty stories appear only when enhanced transaction data supports them.",bg:"#4a2fd0",fg:"#f4efe6",accent:"#39ff14",kind:"ranks",rows:[{name:"Wallet addresses",value:"From your data"}]}
];

export default function Home(){
 const [address,setAddress]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[analysis,setAnalysis]=useState<WrappedResult|null>(null),[loading,setLoading]=useState(false),[storyOpen,setStoryOpen]=useState(false),[example,setExample]=useState(false),[index,setIndex]=useState(0);
 const touch=useRef<{x:number;y:number}|null>(null);
 const live=useMemo(()=>analysis?makeSlides(analysis):[],[analysis]),slides=example?examples:live,active=slides[index];
 async function run(force=false){
  const wallet=address.trim();setNotice("");
  if(!wallet){setError("Enter a Solana wallet address.");return;}
  if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)){setError("That address doesn't look right. Check it and try again.");return;}
  setError("");setLoading(true);let fallback=false;
  try{
   const cached=await getCachedResult(wallet);
   if(!force&&cached&&Date.now()-cached.cachedAt<CACHE_TTL_MS){setAnalysis(cached.result);setIndex(0);setExample(false);setStoryOpen(true);setNotice("Your Wrapped was loaded from this device.");return;}
   if(cached){setAnalysis(cached.result);fallback=true;}
   const response=await fetch("/api/analyze",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({address:wallet,refresh:force})});
   const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Could not analyze this wallet.");
   const result=payload as WrappedResult;setAnalysis(result);await saveCachedResult(wallet,result);setIndex(0);setExample(false);setStoryOpen(true);setNotice("Your 2026 Solana Wrapped is ready.");
  }catch(cause){if(fallback){setIndex(0);setExample(false);setStoryOpen(true);setNotice("Could not refresh right now. Showing your last saved Wrapped.");}else setError(cause instanceof Error?cause.message:"Wallet analysis failed. Try again.");}
  finally{setLoading(false);}
 }
 function close(){setStoryOpen(false);setExample(false);}
 function next(){if(index>=slides.length-1){close();return;}setIndex(i=>i+1);}
 function prev(){setIndex(i=>Math.max(0,i-1));}
 function openExample(){setExample(true);setIndex(0);setStoryOpen(true);}
 function onTouchStart(e:TouchEvent<HTMLDivElement>){const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY};}
 function onTouchEnd(e:TouchEvent<HTMLDivElement>){if(!touch.current)return;const t=e.changedTouches[0],dx=t.clientX-touch.current.x,dy=t.clientY-touch.current.y;touch.current=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)){dx<0?next():prev();}}
 useEffect(()=>{if(!storyOpen||!active||index===slides.length-1)return;const timer=window.setTimeout(()=>setIndex(i=>i+1),5000);return()=>window.clearTimeout(timer);},[storyOpen,index,slides.length,active]);
 useEffect(()=>{if(!storyOpen)return;const old=document.body.style.overflow;document.body.style.overflow="hidden";const key=(e:KeyboardEvent)=>{if(e.key==="Escape")close();if(e.key==="ArrowRight"||e.key===" "){e.preventDefault();setIndex(i=>Math.min(slides.length-1,i+1));}if(e.key==="ArrowLeft"){e.preventDefault();setIndex(i=>Math.max(0,i-1));}};window.addEventListener("keydown",key);return()=>{document.body.style.overflow=old;window.removeEventListener("keydown",key);};});
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();void run();}
 return <main className="landing">
  <div className="chrome-bg landing-chrome" aria-hidden="true"><div/></div>
  <section className="landing-main">
   <a className="built-by" href="#about" onClick={e=>e.preventDefault()}>Made for <b>Solana</b></a>
   <h1 className="hero-title"><span className="line"><span>Your 2026</span></span><span className="line"><span>on Solana,</span></span><span className="line"><span><em className="pop-word">wrapped.</em></span></span></h1>
   <div className="hero-panel">
    <p className="hero-sub">Enter your wallet and find out <span className="rotator"><span className="rot-item">what your year looked like.</span></span></p>
    <form className="handle-form-wrap" onSubmit={submit} noValidate>
     <div className="handle-form"><span className="at" aria-hidden="true">◎</span><input aria-label="Your Solana wallet address" value={address} onChange={e=>{setAddress(e.target.value);setError("");setNotice("");}} placeholder="Your Solana wallet address" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!!error}/><button type="submit" disabled={loading}>{loading?"Reading your wallet…":"Unwrap my year"}</button></div>
     <p className="form-error" role="alert">{error}</p>{notice?<p className="form-note" role="status">{notice}</p>:<p className="form-note">No login, no wallet connection, no seed phrase. Ever.</p>}
    </form>
    <button className="demo-link" type="button" onClick={openExample}>See an example →</button>
   </div>
   <a className="previews" href="#example" aria-label="Preview the Solana Wrapped story" onClick={e=>{e.preventDefault();openExample();}}>
    <div className="pcard p1" style={{background:"#F4EFE6",color:"#121212"}}><div className="pcard-bars"><i className="on"/><i className="on"/><i/><i/><i/><i/></div><div className="pcard-disc at-bl"><span className="dot-disc purple-disc"/></div><div className="pcard-body"><p className="pk">Your year on Solana</p><p className="pbig">2026</p><p className="psub">Every move, in one story.</p></div></div>
    <div className="pcard p2" style={{background:"#1C1160",color:"#F4EFE6"}}><div className="pcard-bars"><i className="on"/><i className="on"/><i className="on"/><i/><i/><i/></div><div className="chrome-bg slide-chrome"><div/></div><div className="pcard-body"><p className="pk">Your on-chain activity</p><p className="prank first"><span>◎</span>Transactions</p><p className="prank"><span>↗</span>Activity days</p><p className="prank"><span>◌</span>Wallet connections</p></div></div>
    <div className="pcard p3" style={{background:"#39FF14",color:"#121212"}}><div className="pcard-bars"><i className="on"/><i className="on"/><i className="on"/><i className="on"/><i className="on"/><i/></div><div className="pcard-disc at-tr"><span className="dot-disc ink-disc"/></div><div className="pcard-body"><p className="pk">Your 2026 story</p><p className="pmid">On-chain.</p><p className="psub">Only what your wallet reveals.</p></div></div>
   </a>
  </section>
  <footer className="landing-foot" id="about"><p className="foot-pitch"><span>Your year, seen differently.</span> <span>Made for the people who make Solana move.</span></p><p className="foot-fine"><span>Public wallet activity only</span> · <span>Not affiliated with Solana or the Solana Foundation</span></p></footer>
  {storyOpen&&active&&<div className="story-shell"><div className="story" style={{"--from":active.bg,"--fg":active.fg,"--accent":active.accent} as React.CSSProperties} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
   <div className="progress" aria-label={"Story card "+(index+1)+" of "+slides.length}>{slides.map((s,i)=><span key={s.id} className={i<index?"done":i===index?"active":""}><i key={s.id+"-"+index}/></span>)}</div>
   <div className="story-top"><span className="story-brand">SOLANA <b>WRAPPED</b></span><button className="story-close" onClick={close} aria-label="Close story"><X size={19}/></button></div>
   <section className={"slide"+(active.kind==="intro"?" chrome":"")} key={active.id}>
    {active.kind==="intro"&&<div className="chrome-bg shell-chrome"><div/></div>}
    <p className="kicker rise" style={{"--delay":".4s"} as React.CSSProperties}>{active.kicker}</p><p className={"big rise"+(active.headline.length>16?" mid":"")} style={{"--delay":".55s"} as React.CSSProperties}>{active.headline}</p><p className="sub rise" style={{"--delay":".75s"} as React.CSSProperties}>{active.sub}</p>
    {active.kind==="intro"&&<span className="chip rise" style={{"--delay":".9s"} as React.CSSProperties}>{active.label}</span>}
    {active.kind==="value"&&<div className="story-value rise" style={{"--delay":".9s"} as React.CSSProperties}><strong>{active.value}</strong><span>{active.label}</span></div>}
    {active.kind==="bars"&&active.bars&&<div className="story-chart rise" style={{"--delay":".9s"} as React.CSSProperties}><div className="bars">{active.bars.map((v,i)=><div key={MONTHS[i]} className={v===Math.max(...active.bars!)?"peak":""} style={{height:Math.max(3,v/Math.max(1,...active.bars!)*100)+"%"}}/>)}</div><div className="bar-labels">{MONTHS.map(m=><span key={m}>{m}</span>)}</div><span className="chart-caption">{active.label}</span></div>}
    {active.kind==="ranks"&&active.rows&&<ol className="rank-list rise" style={{"--delay":".9s"} as React.CSSProperties}>{active.rows.map((r,i)=><li key={r.name} className={i===0?"first":""}><span className="rank-num">{i+1}</span><span className="rank-name">{r.name}</span><span className="rank-count">{r.value}</span></li>)}</ol>}
    {active.kind==="dates"&&active.rows&&<div className="date-list rise" style={{"--delay":".9s"} as React.CSSProperties}>{active.rows.map(r=><div key={r.name}><span>{r.name}</span><b>{r.value}</b></div>)}</div>}
    {active.kind==="summary"&&<div className="summary-card rise" style={{"--delay":".9s"} as React.CSSProperties}><div className="summary-persona">YOUR YEAR<br/>ON SOLANA</div><div className="summary-grid">{(active.rows||[]).map(r=><div className="stat" key={r.name}><span>{r.name}</span><b>{r.value}</b></div>)}</div><div className="summary-brand"><p>{short(analysis?.address||"")}</p><p>{active.note}</p></div></div>}
    {active.kind!=="summary"&&analysis?.truncated&&!example&&<p className="footnote">PARTIAL HISTORY · SCAN LIMIT REACHED</p>}
   </section>
   <button className="story-hit story-hit-left" onClick={prev} aria-label="Previous story card"/><button className="story-hit story-hit-right" onClick={next} aria-label="Next story card"/>
   <div className="story-bottom"><span>{index+1} / {slides.length}</span><span>TAP TO CONTINUE</span><div className="story-actions"><button onClick={prev} disabled={index===0} aria-label="Previous card"><ArrowLeft size={17}/></button><button onClick={next} aria-label={index===slides.length-1?"Close story":"Next card"}>{index===slides.length-1?<Check size={17}/>:<ArrowRight size={17}/>}</button></div></div>
  </div></div>}
 </main>;
}
