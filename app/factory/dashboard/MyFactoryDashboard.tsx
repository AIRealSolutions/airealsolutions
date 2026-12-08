"use client";

import {useEffect,useMemo,useState} from "react";
import styles from "./dashboard.module.css";
import {TIERS,OVERAGE_NOTE,type Tier} from "./tiers";

const SUPABASE_URL="https://xqdsmbyealtammgmpsqe.supabase.co";
const SUPABASE_KEY="sb_publishable_78q5LVudkA7u2hqsecLmAw_br2XlkUB";
const SESSION_KEY="airealsolutions.factory.session.v1";
const FILTER_KEY="airealsolutions.factory.dashboard.org";

type Session={access_token:string;refresh_token?:string;expires_in?:number;expires_at?:number;user:{id:string;email?:string}};
type Org={id:string;name:string};
type Project={id:string;organization_id:string;slug:string;name:string;industry:string|null;summary:string|null;stage:string;progress:number;project_type:string;next_action:string|null;product_url:string|null;deployment_url:string|null;updated_at:string};
type Plan={id:string;code:string;name:string;monthly_price_cents:number;included_credits:number;max_projects:number|null;max_members:number|null;overage_enabled:boolean};
type Subscription={organization_id:string;plan_id:string;status:string;current_period_end:string|null};
type Member={organization_id:string;user_id:string;role:string};
type Agent={id:string;code:string;name:string;description:string;category:string;default_credit_estimate:number};
type Addon={id:string;code:string;name:string;description:string;category:string;setup_credit_estimate:number;monthly_credit_estimate:number;billing_mode:string;external_cost_notes:string|null};
type Ledger={credits:number;organization_id:string|null};
type Wallet={balance:number;granted:number;used:number;status:string};
type Allowance={free_used:number;free_left:number;next_cost:number};
type Counts=Record<string,number>;

const TABS=[
 {id:"overview",label:"Overview"},
 {id:"tools",label:"My Tools"},
 {id:"projects",label:"Projects"},
 {id:"team",label:"Team"},
 {id:"add",label:"Add a Tool"},
 {id:"plan",label:"Plan & Billing"},
] as const;
type TabId=typeof TABS[number]["id"];
const LIVE_STAGES=new Set(["live","launched","launch","operate","operating","growth","scale","maintenance"]);
const PAUSED_STAGES=new Set(["paused","archived","on_hold","cancelled"]);

function readFilter(){try{return localStorage.getItem(FILTER_KEY)||"all"}catch{return "all"}}
function writeFilter(v:string){try{localStorage.setItem(FILTER_KEY,v)}catch{}}
async function authRequest(path:string,body:unknown){const response=await fetch(`${SUPABASE_URL}/auth/v1/${path}`,{method:"POST",headers:{apikey:SUPABASE_KEY,"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data?.message||data?.msg||"Session refresh failed.");return data}
async function fetchUser(token:string){const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${token}`}});const d=await r.json().catch(()=>({}));if(!r.ok||!d?.id)throw new Error("Session expired.");return d}
function saveSession(session:Session){const expiresAt=session.expires_at||Math.floor(Date.now()/1000)+(session.expires_in||3600);localStorage.setItem(SESSION_KEY,JSON.stringify({...session,expires_at:expiresAt}))}
async function getSession():Promise<Session|null>{const raw=localStorage.getItem(SESSION_KEY);if(!raw)return null;let session=JSON.parse(raw) as Session;try{const user=await fetchUser(session.access_token);session={...session,user};saveSession(session);return session}catch{}if(!session.refresh_token){localStorage.removeItem(SESSION_KEY);return null}try{const refreshed=await authRequest("token?grant_type=refresh_token",{refresh_token:session.refresh_token}) as Session;if(!refreshed.access_token)return null;saveSession(refreshed);return refreshed}catch{localStorage.removeItem(SESSION_KEY);return null}}
async function rpc(name:string,body:object,session:Session){const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`,{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.message||"Factory action failed.");return d}
async function rest(path:string,session:Session){const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${session.access_token}`},cache:"no-store"});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.message||`Factory request failed (${r.status}).`);return d}
/** A best-effort read: a missing table or a denied RPC must not take the whole dashboard down. */
async function optional<T>(p:Promise<T>,fallback:T):Promise<T>{try{return await p}catch{return fallback}}
function title(v:string){return(v||"").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}
function money(v:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(v||0)}
function arr<T>(v:unknown):T[]{return Array.isArray(v)?v as T[]:[]}
function countBy(rows:{project_id:string}[]):Counts{const out:Counts={};for(const row of rows)out[row.project_id]=(out[row.project_id]||0)+1;return out}
function liveUrl(p:Project){return p.product_url||p.deployment_url||null}
function statusOf(p:Project):"live"|"paused"|"build"{if(PAUSED_STAGES.has(p.stage))return "paused";if(liveUrl(p)||LIVE_STAGES.has(p.stage))return "live";return "build"}
function pct(n:number,d:number){return d>0?Math.min(100,Math.round(n/d*100)):0}

function Meter({label,used,limit,unit,note}:{label:string;used:number;limit:number|null;unit:string;note?:string}){
 const p=limit===null?8:pct(used,limit),warn=limit!==null&&p>=80;
 return <article className={styles.meter}>
  <small>{label}</small>
  <strong>{used.toLocaleString()}<span> / {limit===null?"Unlimited":limit.toLocaleString()} {unit}</span></strong>
  <i><b className={warn?styles.warn:undefined} style={{width:`${p}%`}}/></i>
  {note&&<p>{note}</p>}
 </article>;
}

export default function MyFactoryDashboard(){
 const[session,setSession]=useState<Session|null>(null);
 const[projects,setProjects]=useState<Project[]>([]);
 const[features,setFeatures]=useState<Counts>({});
 const[automations,setAutomations]=useState<Counts>({});
 const[plans,setPlans]=useState<Plan[]>([]);
 const[subs,setSubs]=useState<Subscription[]>([]);
 const[members,setMembers]=useState<Member[]>([]);
 const[agents,setAgents]=useState<Agent[]>([]);
 const[addons,setAddons]=useState<Addon[]>([]);
 const[ledgerRows,setLedgerRows]=useState<Ledger[]>([]);
 const[wallet,setWallet]=useState<Wallet|null>(null);
 const[allowance,setAllowance]=useState<Allowance|null>(null);
 const[orgs,setOrgs]=useState<Org[]>([]);
 const[isAdmin,setIsAdmin]=useState(false);
 const[promo,setPromo]=useState(""),[walletMessage,setWalletMessage]=useState("");
 const[loading,setLoading]=useState(true),[error,setError]=useState(""),[deleting,setDeleting]=useState("");
 const[orgFilter,setOrgFilter]=useState("all");
 const[tab,setTab]=useState<TabId>("overview");
 const[audience,setAudience]=useState<Tier["audience"]>("personal");

 useEffect(()=>{setOrgFilter(readFilter());const sync=()=>{const h=window.location.hash.slice(1);if(TABS.some(t=>t.id===h))setTab(h as TabId)};sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[]);
 useEffect(()=>{void load()},[]);
 function pickTab(id:TabId){setTab(id);history.pushState(null,"",`#${id}`);window.scrollTo({top:0,behavior:"smooth"})}

 async function load(){setLoading(true);setError("");try{
  const s=await getSession();if(!s){window.location.assign("/login");return}setSession(s);
  const[p,f,a,pl,ag,ad,ledger,walletRows,og,sb,mb,al,admin]=await Promise.all([
   rest("factory_projects?select=id,organization_id,slug,name,industry,summary,stage,progress,project_type,next_action,product_url,deployment_url,updated_at&order=updated_at.desc",s),
   rest("factory_features?select=project_id",s),
   rest("factory_automations?select=project_id",s),
   rest("factory_plans?select=id,code,name,monthly_price_cents,included_credits,max_projects,max_members,overage_enabled&order=monthly_price_cents.asc",s),
   rest("factory_agent_specialties?select=id,code,name,description,category,default_credit_estimate&order=category.asc,name.asc",s),
   rest("factory_addons?select=id,code,name,description,category,setup_credit_estimate,monthly_credit_estimate,billing_mode,external_cost_notes&active=eq.true&order=category.asc,name.asc",s),
   rest("factory_credit_ledger?select=credits,organization_id",s),
   rpc("factory_my_wallet",{},s),
   rest("factory_organizations?select=id,name&order=created_at.asc",s),
   optional(rest("factory_subscriptions?select=organization_id,plan_id,status,current_period_end&status=in.(active,trialing,past_due)",s),[]),
   optional(rest("factory_memberships?select=organization_id,user_id,role",s),[]),
   optional(rpc("factory_my_project_allowance",{},s),[]),
   optional(rpc("factory_is_admin",{},s),false),
  ]);
  setProjects(arr(p));setFeatures(countBy(arr(f)));setAutomations(countBy(arr(a)));setPlans(arr(pl));setAgents(arr(ag));setAddons(arr(ad));
  setLedgerRows(arr(ledger));setWallet(arr<Wallet>(walletRows)[0]||null);setOrgs(arr(og));setSubs(arr(sb));setMembers(arr(mb));
  setAllowance(arr<Allowance>(al)[0]||null);setIsAdmin(admin===true);
 }catch(e){setError(e instanceof Error?e.message:"Could not load My Factory.")}finally{setLoading(false)}}

 async function redeemPromo(){if(!session||!promo.trim())return;setWalletMessage("");try{const bal=await rpc("factory_redeem_promo",{promo_code:promo.trim()},session);setWalletMessage(`Promotion applied. New balance: ${Number(bal).toLocaleString()} credits.`);setPromo("");await load()}catch(e){setWalletMessage(e instanceof Error?e.message:"Could not redeem promotion.")}}
 async function deleteProject(p:Project){if(!session)return;const typed=window.prompt(`Delete "${p.name}" permanently?\n\nThis removes the project and everything in it (features, agent runs, previews, site specs, briefs). Credits already spent are not refunded, and a deleted project still counts toward your free projects. A GitHub repo or Vercel project it created is not deleted.\n\nType the project name to confirm:`);if(typed===null)return;if(typed.trim()!==p.name.trim()){window.alert("The name did not match. Nothing was deleted.");return}setDeleting(p.id);try{const r=await fetch(`${SUPABASE_URL}/rest/v1/factory_projects?id=eq.${p.id}`,{method:"DELETE",headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${session.access_token}`,Prefer:"return=representation"}});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.message||`Delete failed (${r.status}).`);if(!Array.isArray(d)||d.length===0)throw new Error("Only an owner or admin of this project's Factory can delete it.");setProjects(list=>list.filter(x=>x.id!==p.id))}catch(e){window.alert(e instanceof Error?e.message:"Could not delete the project.")}finally{setDeleting("")}}
 function signOut(){localStorage.removeItem(SESSION_KEY);window.location.assign("/login")}

 const multiOrg=orgs.length>1,activeOrg=multiOrg&&orgs.some(o=>o.id===orgFilter)?orgFilter:"all";
 const orgName=(id:string)=>orgs.find(o=>o.id===id)?.name||"Factory";
 function pickOrg(v:string){setOrgFilter(v);writeFilter(v)}
 const shownProjects=useMemo(()=>activeOrg==="all"?projects:projects.filter(p=>p.organization_id===activeOrg),[projects,activeOrg]);
 const grouped=useMemo(()=>({live:shownProjects.filter(p=>statusOf(p)==="live"),build:shownProjects.filter(p=>statusOf(p)==="build"),paused:shownProjects.filter(p=>statusOf(p)==="paused")}),[shownProjects]);
 const ledgerCredits=(activeOrg==="all"?ledgerRows:ledgerRows.filter(l=>l.organization_id===activeOrg)).reduce((sum,l)=>sum+(Number(l.credits)||0),0);
 const balance=activeOrg==="all"&&wallet?Number(wallet.balance):ledgerCredits;

 // The plan in force: the subscription on the selected Factory, or the first one found.
 const sub=subs.find(s=>activeOrg==="all"||s.organization_id===activeOrg)||null;
 const plan=sub?plans.find(p=>p.id===sub.plan_id)||null:null;
 const tier=plan?TIERS.find(t=>t.code===plan.code)||null:null;
 const toolLimit:number|null=tier?tier.tools:plan?plan.max_projects:(allowance?(allowance.free_used+allowance.free_left):2);
 const seatLimit:number|null=tier?tier.users:plan?plan.max_members:1;
 const planName=tier?tier.name:plan?plan.name:"Free start";
 const scopeOrgs=activeOrg==="all"?orgs:orgs.filter(o=>o.id===activeOrg);
 const seatCount=new Set(members.filter(m=>scopeOrgs.some(o=>o.id===m.organization_id)).map(m=>m.user_id)).size||1;
 const tierAudience=tier?.audience;
 useEffect(()=>{if(tierAudience)setAudience(tierAudience)},[tierAudience]);
 const granted=Number(wallet?.granted||0),used=Number(wallet?.used||0);

 if(loading)return <section className={styles.shell}><div className={styles.loading}>Loading your Factory…</div></section>;
 if(error)return <section className={styles.shell}><div className={styles.error}><h1>My Factory</h1><p>{error}</p><button className="button button-primary" onClick={load}>Try again</button></div></section>;

 const orgPicker=multiOrg&&<div className={styles.orgFilter} role="group" aria-label="Filter by Factory"><span>Factory</span>{[{id:"all",name:"All Factories"},...orgs].map(o=>{const n=o.id==="all"?projects.length:projects.filter(p=>p.organization_id===o.id).length;return <button type="button" key={o.id} aria-pressed={activeOrg===o.id} className={activeOrg===o.id?styles.orgActive:undefined} onClick={()=>pickOrg(o.id)}>{o.name} <small>{n}</small></button>})}</div>;

 const projectCard=(p:Project)=><article className={styles.project} key={p.id}>
  <div className={styles.projectTop}>
   <div><span className="product-tag">{title(p.project_type)}</span>{multiOrg&&activeOrg==="all"&&<span className={styles.orgTag}>{orgName(p.organization_id)}</span>}<h3>{p.name}</h3><p>{p.summary||p.industry||"Factory project"}</p></div>
   <div className={styles.progress}><strong>{p.progress}%</strong><span>{title(p.stage)}</span><i><b style={{width:`${p.progress}%`}}/></i></div>
  </div>
  <div className={styles.projectStats}><span><small>Features</small><strong>{features[p.id]||0}</strong></span><span><small>Automations</small><strong>{automations[p.id]||0}</strong></span><span><small>Updated</small><strong>{new Date(p.updated_at).toLocaleDateString()}</strong></span></div>
  <div className={styles.next}>
   <span><small>Next Factory action</small><strong>{p.next_action||"Define the next gate"}</strong></span>
   <span className={styles.actions}>
    <button type="button" className={styles.delete} disabled={deleting===p.id} onClick={()=>void deleteProject(p)}>{deleting===p.id?"Deleting…":"Delete"}</button>
    {liveUrl(p)&&<a href={liveUrl(p)!} target="_blank" rel="noreferrer">Open tool ↗</a>}
    <a className={styles.open} href={`/factory/projects/${p.slug}`}>Open Workspace →</a>
   </span>
  </div>
 </article>;

 const group=(label:string,list:Project[],empty:string)=><div className={styles.group}><h3>{label} <small>{list.length}</small></h3>{list.length===0?<div className={styles.emptySmall}>{empty}</div>:<div className={styles.projects}>{list.map(projectCard)}</div>}</div>;

 return <section className={styles.shell}>
  <div className={styles.hero}>
   <div><span className="product-tag">{planName} plan</span><h1>My <span>Factory.</span></h1><p>Your tools, your projects and your AI team in one place.</p>
    {isAdmin&&<p><a className="button button-secondary" href="/office/factory-accounts">Admin — Accounts & Credits</a></p>}</div>
   <div className={styles.account}><small>Signed in as</small><strong>{session?.user?.email}</strong><button type="button" onClick={signOut}>Sign out</button></div>
  </div>

  <nav className={styles.tabs} role="tablist" aria-label="My Factory sections">
   {TABS.map(t=>{const n=t.id==="tools"?grouped.live.length:t.id==="projects"?shownProjects.length:null;return <button key={t.id} type="button" role="tab" aria-selected={tab===t.id} className={tab===t.id?styles.tabActive:undefined} onClick={()=>pickTab(t.id)}>{t.label}{n!==null&&<small>{n}</small>}</button>})}
  </nav>
  {orgPicker}

  {tab==="overview"&&<>
   <div className={styles.meters}>
    <Meter label="Tools" used={shownProjects.length} limit={toolLimit} unit="tools" note={plan||tier?undefined:allowance?`${allowance.free_left} free left, then ${allowance.next_cost} credits per project.`:"2 free projects to start."}/>
    <Meter label="Credits used" used={used} limit={granted||null} unit="credits" note={`${balance.toLocaleString()} credits available`}/>
    <Meter label="Team seats" used={seatCount} limit={seatLimit} unit="users"/>
   </div>
   <div className={styles.quick}>
    <a className="button button-primary" href="/build">+ Build a new tool</a>
    <button type="button" className="button button-secondary" onClick={()=>pickTab("tools")}>Open my tools</button>
    <button type="button" className="button button-secondary" onClick={()=>pickTab("plan")}>{plan||tier?"Change plan":"See plans"}</button>
   </div>
   <div className={styles.toolbar}><div><h2>Up next</h2><p>The latest step on each project you are building.</p></div></div>
   {grouped.build.length===0?<div className={styles.empty}>Nothing in progress. <a href="/build">Start a new tool →</a></div>:
    <div className={styles.nextList}>{grouped.build.slice(0,5).map(p=><a key={p.id} href={`/factory/projects/${p.slug}`}><span><strong>{p.name}</strong><small>{title(p.stage)} · {p.progress}%</small></span><em>{p.next_action||"Define the next gate"}</em><b>→</b></a>)}</div>}
  </>}

  {tab==="tools"&&<>
   <div className={styles.toolbar}><div><h2>My tools</h2><p>Live tools you and your team use every day.</p></div><a className="button button-primary" href="/build">+ Build a new tool</a></div>
   {grouped.live.length===0?<div className={styles.empty}>Your tools appear here once they go live. <button type="button" className={styles.linkButton} onClick={()=>pickTab("projects")}>See projects in progress →</button></div>:
    <div className={styles.toolGrid}>{grouped.live.map(p=><article key={p.id} className={styles.tool}>
     <span className="product-tag">{p.industry||title(p.project_type)}</span>
     <h3>{p.name}</h3><p>{p.summary||"Factory tool"}</p>
     <div className={styles.actions}>{liveUrl(p)&&<a className={styles.open} href={liveUrl(p)!} target="_blank" rel="noreferrer">Launch ↗</a>}<a href={`/factory/projects/${p.slug}`}>Manage</a></div>
    </article>)}</div>}
  </>}

  {tab==="projects"&&<>
   <div className={styles.toolbar}><div><h2>Projects</h2><p>Every tool from discovery to launch, sorted by where it stands.</p></div><div className={styles.actions}><a href="/recycling/start" title="YardBoost: industry onboarding for recycling centers and scrap yards">♻ Recycling Yard Project</a><a className={styles.open} href="/build">+ Build New Project</a></div></div>
   {group("In build",grouped.build,"Nothing in build right now.")}
   {group("Live",grouped.live,"No live tools yet.")}
   {grouped.paused.length>0&&group("Paused",grouped.paused,"")}
  </>}

  {tab==="team"&&<>
   <div className={styles.toolbar}><div><h2>Team</h2><p>{seatLimit===null?"Your plan includes unlimited users.":`Your ${planName} plan includes ${seatLimit} ${seatLimit===1?"user":"users"}.`}</p></div><a className="button button-secondary" href="/contact">Request a seat</a></div>
   <div className={styles.projects}>{scopeOrgs.map(o=>{const list=members.filter(m=>m.organization_id===o.id);return <article key={o.id} className={styles.project}>
    <div className={styles.projectTop}><div><span className="product-tag">Factory</span><h3>{o.name}</h3><p>{projects.filter(p=>p.organization_id===o.id).length} projects</p></div><div className={styles.progress}><strong>{list.length||1}</strong><span>{(list.length||1)===1?"member":"members"}</span></div></div>
    <ul className={styles.memberList}>{(list.length?list:[{organization_id:o.id,user_id:session?.user.id||"",role:"owner"}]).map(m=><li key={m.user_id}><span>{m.user_id===session?.user.id?`You (${session?.user.email})`:"Team member"}</span><em>{title(m.role)}</em></li>)}</ul>
   </article>})}</div>
  </>}

  {tab==="add"&&<>
   <div className={styles.toolbar}><div><h2>Add a tool</h2><p>Start a new project, or add an agent or building block to one you have.</p></div><a className="button button-primary" href="/build">+ Build New Project</a></div>
   <h3 className={styles.sub}>AI team</h3>
   <div className={styles.catalog}>{agents.map(a=><article key={a.id}><span className="product-tag">{title(a.category)}</span><h4>{a.name}</h4><p>{a.description}</p><small>About {a.default_credit_estimate.toLocaleString()} credits per task</small></article>)}</div>
   <h3 className={styles.sub}>Add-ons</h3>
   <div className={styles.catalog}>{addons.map(a=><article key={a.id}><span className="product-tag">{a.category}</span><h4>{a.name}</h4><p>{a.description}</p><small>{a.setup_credit_estimate.toLocaleString()} setup credits · ~{a.monthly_credit_estimate.toLocaleString()} / mo</small></article>)}</div>
  </>}

  {tab==="plan"&&<>
   <div className={styles.toolbar}><div><h2>Credit wallet</h2><p>Credits pay for agent work, automations and add-ons.</p></div></div>
   <article className={styles.project}><div className={styles.projectTop}>
    <div><span className="product-tag">{title(wallet?.status||"active")} account</span><h3>{balance.toLocaleString()} credits available</h3><p>{granted.toLocaleString()} granted · {used.toLocaleString()} used</p></div>
    <div><label>Promotion code<br/><input value={promo} onChange={e=>setPromo(e.target.value.toUpperCase())} placeholder="ENTER CODE"/></label> <button className="button button-primary" type="button" onClick={()=>void redeemPromo()}>Redeem</button>{walletMessage&&<p>{walletMessage}</p>}</div>
   </div></article>
   <div className={styles.toolbar}><div><h2>Plans</h2><p>{plan?`You are on ${planName}${plan&&!tier?` (${money(plan.monthly_price_cents/100)}/mo)`:""}.`:"You are on the free start: 2 projects free."} {OVERAGE_NOTE}</p></div>
    <div className={styles.segment} role="group" aria-label="Plan type">{(["personal","business"] as const).map(a=><button key={a} type="button" aria-pressed={audience===a} className={audience===a?styles.tabActive:undefined} onClick={()=>setAudience(a)}>{a==="personal"?"Personal":"Business"}</button>)}</div>
   </div>
   <div className={styles.tiers}>{TIERS.filter(t=>t.audience===audience).map(t=>{const current=tier?.code===t.code;return <article key={t.code} className={`${styles.tier} ${t.featured?styles.featured:""} ${current?styles.current:""}`}>
    {current?<span className={styles.badge}>Current plan</span>:t.featured&&<span className={styles.badge}>Most popular</span>}
    <h3>{t.name}</h3><p className={styles.price}><strong>{t.price}</strong>{t.per}</p><p>{t.pitch}</p>
    <ul><li><b>{t.tools===null?"Unlimited":t.tools}</b> {t.tools===1?"tool":"tools"}</li><li><b>{t.users===null?"25+":t.users}</b> {t.users===1?"user":"users"}</li><li>{t.credits}</li>{t.includes.map(i=><li key={i}>{i}</li>)}</ul>
    {current?<button type="button" className="button button-secondary" disabled>Your plan</button>:<a className="button button-primary" href={`/contact?plan=${t.code}`}>{t.code==="enterprise"?"Talk to us":"Choose "+t.name}</a>}
   </article>})}</div>
  </>}
 </section>;
}
