"use client";
import {useEffect,useMemo,useState} from "react";
import {factoryToken} from "../../connections/session";
import {notifyProjectChanged} from "./projectEvents";
const URL="https://xqdsmbyealtammgmpsqe.supabase.co",KEY="sb_publishable_78q5LVudkA7u2hqsecLmAw_br2XlkUB",SESSION="airealsolutions.factory.session.v1";
type Session={access_token:string;user:{id:string}}; type Synthesis={version:number;generatedAt:string;product_summary:string;problem_statement:string;desired_outcomes:string[];users_and_roles:string[];requirements:string[];user_stories:string[];acceptance_criteria:string[];screens_and_content:string[];workflows:string[];automation_opportunities:string[];integrations:string[];data_and_security:string[];economics_questions:string[];assumptions:string[];open_questions:string[];recommended_agents:string[];recommended_addons:string[];build_sequence:string[]};
async function rest(path:string,s:Session,init:RequestInit={}){const r=await fetch(URL+"/rest/v1/"+path,{...init,headers:{apikey:KEY,Authorization:"Bearer "+s.access_token,"Content-Type":"application/json",...(init.headers||{})}});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.message||"Factory request failed.");return d}
const split=(v:string)=>v.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
function make(name:string,a:Record<string,string>,version:number):Synthesis{const users=split(a.users||"Administrator, Staff user, Customer / external user"),req=split(a.mustHave||"Authenticated workspace, Primary workflow, Search and status tracking, Activity history"),autos=split(a.automation||"Status and deadline monitoring, Recurring project summary"),ints=split(a.integrations||"Supabase, Vercel, Email / notifications");return{version,generatedAt:new Date().toISOString(),product_summary:a.idea||`${name} is a Factory-built software and automation product.`,problem_statement:a.problem||"Problem requires discovery confirmation.",desired_outcomes:split(a.desiredOutcome||a.success||"Reduce manual work, Improve visibility and reliability"),users_and_roles:users,requirements:req,user_stories:users.slice(0,6).map(u=>`As a ${u}, I need the system to support my permitted workflow so I can complete work reliably.`),acceptance_criteria:req.map(x=>`${x} works for the correct authorized role and records consequential activity.`),screens_and_content:["Sign in / access","Dashboard","Primary record / project workspace","Search / filter","Activity & audit history","Settings & permissions"],workflows:split(a.currentProcess||"Receive or create record, Validate and route work, Track status, Review exceptions, Complete and log outcome"),automation_opportunities:autos,integrations:ints,data_and_security:["Organization/project tenant isolation","Row-level security","Least privilege","Audit trail","Secrets remain server-side",a.dataSensitivity||"Data classification requires confirmation"],economics_questions:["Who pays for this outcome?","What cost, delay, error, or missed revenue does it remove?","What setup and recurring price is supportable?","What is the build and monthly operating cost?","How many customers are required for break-even?"],assumptions:["MVP should be the smallest useful product","Human approval is retained for consequential actions","Shared infrastructure is acceptable only until security, scale, economics or maturity justify graduation"],open_questions:[!a.budget?"Confirm budget / investment range":"",!a.timeline?"Confirm launch timeline":"",!a.approvals?"Identify required human approvals and exceptions":""].filter(Boolean),recommended_agents:["Factory Manager","Software Architect","Developer","Automation Engineer","QA & Security","Deployment Agent"],recommended_addons:split(a.addons||"").length?split(a.addons):["Email Automation","Document Generation","Search & Knowledge Base"],build_sequence:["Approve product synthesis","Validate economics","Approve architecture","Materialize MVP tasks","Develop in small testable changes","Deliver approved changes to GitHub","Verify Vercel deployment","Run QA and security gate","Approve launch","Monitor and improve"]}}
type Row={id:string;version:number;status:string;content:Synthesis&{source?:string;model?:string}};
type Run={model:string;credits:number;costUsd:number;fellBack:boolean};
export default function ProductSynthesisPanel({projectSlug}:{projectSlug:string}){
  const[s,setS]=useState<Session|null>(null),[project,setProject]=useState<any>(null),[answers,setAnswers]=useState<Record<string,string>>({});
  const[syn,setSyn]=useState<(Synthesis&{source?:string;model?:string})|null>(null),[draftId,setDraftId]=useState<string|null>(null);
  const[approved,setApproved]=useState<number|null>(null),[latest,setLatest]=useState(0),[aiReady,setAiReady]=useState<boolean|null>(null);
  const[run,setRun]=useState<Run|null>(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState<""|"ai"|"approve">("");
  useEffect(()=>{void(async()=>{
    void loadQuote();
    try{
      const raw=localStorage.getItem(SESSION);if(!raw)return setMsg("Sign in to load onboarding data.");
      const saved=JSON.parse(raw);const fresh=await factoryToken().catch(()=>null);const ss={...saved,access_token:fresh||saved?.access_token};setS(ss);
      const ps=await rest("factory_projects?slug=eq."+encodeURIComponent(projectSlug)+"&select=id,name,stage,progress&limit=1",ss);const p=ps?.[0];if(!p)return setMsg("Project not available.");setProject(p);
      const ar=await rest("factory_intake_answers?project_id=eq."+p.id+"&select=field_key,answer",ss);const m:Record<string,string>={};ar.forEach((r:any)=>m[r.field_key]=typeof r.answer==="string"?r.answer:"");setAnswers(m);
      const rows:Row[]=await rest("factory_product_syntheses?project_id=eq."+p.id+"&select=id,version,content,status&order=version.desc&limit=20",ss);
      setLatest(rows[0]?.version??0);
      const lastApproved=rows.find(r=>r.status==="approved");setApproved(lastApproved?.version??null);
      const show=rows[0]&&rows[0].status==="draft"?rows[0]:lastApproved;
      if(show){setSyn({...show.content,version:show.version});setDraftId(show.status==="draft"?show.id:null)}
    }catch(e){setMsg(e instanceof Error?e.message:"Could not load synthesis.")}
  })()},[projectSlug]);
  // What the next AI run costs, priced by the server the same way it charges.
  const[quote,setQuote]=useState<{free:boolean;credits:number}|null>(null);
  async function loadQuote(){try{const t=await factoryToken();const r=await fetch("/api/factory/synthesis?project="+encodeURIComponent(projectSlug),t?{headers:{Authorization:"Bearer "+t}}:{});const d=await r.json();setAiReady(Boolean(d?.configured));setQuote(d?.quote??null)}catch{setAiReady(false)}}
  const next=useMemo(()=>latest+1,[latest]);
  function template(){if(!project)return;setSyn(make(project.name,answers,next));setDraftId(null);setRun(null);setMsg("Template draft built from the saved onboarding (no AI). Review before approval.")}
  async function generateAI(){
    if(!s||!project)return;setBusy("ai");setMsg("The Spec Agent is reading the onboarding and writing the synthesis. This can take a minute or two…");
    try{
      const r=await fetch("/api/factory/synthesis",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.access_token},body:JSON.stringify({project:projectSlug})});
      const d=await r.json().catch(()=>null);
      if(!r.ok){if(r.status===503){setAiReady(false);template();setMsg((d?.error||"The Spec Agent is not set up.")+" A template draft was built instead.");return}throw new Error(d?.error||"The Spec Agent failed.")}
      const row:Row=d.synthesis;setSyn({...row.content,version:row.version});setDraftId(row.id);setLatest(row.version);setRun(d.run);
      setMsg(`Spec Agent drafted v${row.version}. Review it, then approve.`);notifyProjectChanged();void loadQuote()
    }catch(e){setMsg(e instanceof Error?e.message:"The Spec Agent failed.")}finally{setBusy("")}
  }
  async function approve(){if(!s||!project||!syn)return;setBusy("approve");try{const now=new Date().toISOString();
    if(draftId){await rest("factory_product_syntheses?id=eq."+draftId,s,{method:"PATCH",body:JSON.stringify({status:"approved",approved_at:now})})}
    else{await rest("factory_product_syntheses",s,{method:"POST",body:JSON.stringify({project_id:project.id,version:syn.version,content:syn,status:"approved",created_by:s.user.id,approved_at:now})})}
    await rest("factory_product_syntheses?project_id=eq."+project.id+"&status=eq.approved&version=lt."+syn.version,s,{method:"PATCH",body:JSON.stringify({status:"superseded"})});
    await rest("factory_artifacts",s,{method:"POST",body:JSON.stringify({project_id:project.id,artifact_type:"product_synthesis",title:`Product Synthesis v${syn.version}`,content:syn})});await rest("factory_project_assembly?project_id=eq."+project.id+"&stage_code=eq.intake",s,{method:"PATCH",body:JSON.stringify({status:"passed",completed_at:now})});await rest("factory_project_assembly?project_id=eq."+project.id+"&stage_code=eq.synthesis",s,{method:"PATCH",body:JSON.stringify({status:"passed",output:{version:syn.version,source:syn.source||"template"},started_at:now,completed_at:now})});await rest("factory_project_assembly?project_id=eq."+project.id+"&stage_code=eq.architecture",s,{method:"PATCH",body:JSON.stringify({status:"ready"})});
    setApproved(syn.version);setLatest(v=>Math.max(v,syn.version));setDraftId(null);setMsg(`Product Synthesis v${syn.version} approved. Next: generate and approve the Architecture below.`);notifyProjectChanged()}catch(e){setMsg(e instanceof Error?e.message:"Could not approve synthesis.")}finally{setBusy("")}}
  const pending=syn&&approved!==syn.version;
  return <section id="product-synthesis" style={{marginTop:32,border:"1px solid #ddd",borderRadius:18,padding:24}}><span className="product-tag">Factory Manager</span><h2>AI Product Synthesis</h2><p>This station converts the entire onboarding record into the canonical work order consumed by architecture, development, GitHub delivery, deployment and QA.</p>
    <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
      {aiReady!==false&&<button className="button button-primary" onClick={()=>void generateAI()} disabled={!project||!!busy}>{busy==="ai"?"Spec Agent working…":`${syn?"Regenerate with AI":"Generate with AI"}${quote?(quote.free?" (free)":` (${quote.credits.toLocaleString()} credits)`):""}`}</button>}
      <button className={aiReady===false?"button button-primary":"button button-secondary"} onClick={template} disabled={!project||!!busy}>{aiReady===false?(syn?"Regenerate":"Generate Product Synthesis"):"Template draft (free)"}</button>
      {pending&&<button className="button button-secondary" onClick={()=>void approve()} disabled={!!busy}>{busy==="approve"?"Saving…":`Approve v${syn!.version}`}</button>}
    </div>
    {aiReady===false&&<p><small>The AI Spec Agent is not configured on this server, so drafts come from the template.</small></p>}
    {msg&&<p>{msg}</p>}
    {syn&&<p><small>Version {syn.version} · {syn.source==="spec_agent"?`written by the Spec Agent (${syn.model||"Claude"})`:"template draft"}{run?` · ${run.credits} credits · about $${run.costUsd.toFixed(3)} model cost${run.fellBack?" · answered by a fallback model":""}`:""}{approved===syn.version?" · approved":" · not approved yet"}</small></p>}
    {syn&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",gap:14,marginTop:20}}><Card t="Product Summary" a={[syn.product_summary]}/><Card t="Problem" a={[syn.problem_statement]}/><Card t="Desired Outcomes" a={syn.desired_outcomes}/><Card t="Users & Roles" a={syn.users_and_roles}/><Card t="Requirements" a={syn.requirements}/><Card t="User Stories" a={syn.user_stories}/><Card t="Acceptance Criteria" a={syn.acceptance_criteria}/><Card t="Screens & Content" a={syn.screens_and_content}/><Card t="Workflows" a={syn.workflows}/><Card t="Automations" a={syn.automation_opportunities}/><Card t="Integrations" a={syn.integrations}/><Card t="Data & Security" a={syn.data_and_security}/><Card t="Economic Questions" a={syn.economics_questions}/><Card t="Assumptions" a={syn.assumptions}/><Card t="Open Questions" a={syn.open_questions}/><Card t="Agent Team" a={syn.recommended_agents}/><Card t="Add-ons" a={syn.recommended_addons}/><Card t="Build Sequence" a={syn.build_sequence}/></div>}</section>}
function Card({t,a}:{t:string;a:string[]}){return <article style={{border:"1px solid #e2e2e2",borderRadius:12,padding:16}}><h3>{t}</h3>{a.length?<ul>{a.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p>None identified.</p>}</article>}
