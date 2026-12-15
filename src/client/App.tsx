import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity, Bot, Building2, CalendarClock, ChartNoAxesCombined,
  CirclePause, Command, Compass, FileText, Gauge, Handshake,
  Inbox, Layers3, LogOut, Plus, Search, ShieldCheck, Sparkles,
  Users, Zap, X, RefreshCw, LockKeyhole, Globe2, BriefcaseBusiness,
} from 'lucide-react';

type Member = { id:string; email:string; display_name:string; role:'owner'|'admin'|'operator'|'viewer'; status:'active'|'disabled' };
type Business = { id:string; name:string; website_url:string|null; domain:string|null; industry:string; city:string|null; pipeline_stage:string; priority:string; score:number|null };
type Service = { id:string; name:string; category:string; status:string; description:string; currency:string; price_min:number|null; price_max:number|null };
type TeamMember = Member & { created_at:string };
type AppState = 'loading'|'access_required'|'bootstrap_required'|'blocked'|'ready';

async function api<T>(path:string, options:RequestInit = {}):Promise<T> {
  const response = await fetch('/api' + path, {
    ...options,
    credentials:'same-origin',
    headers:{ ...(options.body ? {'content-type':'application/json'} : {}), ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({})) as Record<string,unknown>;
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : 'Request failed';
    throw new Error(message);
  }
  return data as T;
}

const navigation = [
  { name:'Overview', icon:Gauge },
  { name:'Leads & CRM', icon:Layers3 },
  { name:'Services', icon:BriefcaseBusiness },
  { name:'AI Agents', icon:Bot },
  { name:'Conversations', icon:Inbox },
  { name:'Campaigns', icon:Zap },
  { name:'Proposals', icon:FileText },
  { name:'Analytics', icon:ChartNoAxesCombined },
  { name:'Team', icon:Users },
  { name:'Compliance', icon:ShieldCheck },
];

function Metric({label,value,note,icon:Icon}:{label:string;value:string;note:string;icon:typeof Users}) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><Icon size={17}/></div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></article>;
}

function AccessGate({state,onBootstrap,busy,error}:{state:AppState;onBootstrap:()=>void;busy:boolean;error:string}) {
  if(state==='loading') return <div className="gate-screen"><div className="gate-card"><div className="brand-mark large"><Command size={24}/></div><h1>Connecting your workspace</h1><p>Checking your protected Cloudflare Access identity.</p><div className="gate-spinner"/></div></div>;
  if(state==='bootstrap_required') return <div className="gate-screen"><div className="gate-card"><div className="brand-mark large"><Sparkles size={24}/></div><div className="eyebrow">FIRST-TIME WORKSPACE SETUP</div><h1>Claim your owner workspace.</h1><p>Your email has passed Cloudflare Access. Create the first owner record to initialize the workspace. This can only happen once.</p>{error && <div className="form-error">{error}</div>}<button className="primary-button wide" disabled={busy} onClick={onBootstrap}>{busy?'Setting up…':'Activate owner workspace'}</button><span className="gate-foot">Identity verified by Cloudflare Access · Passwords are not stored here</span></div></div>;
  if(state==='blocked') return <div className="gate-screen"><div className="gate-card"><div className="gate-icon"><LockKeyhole size={24}/></div><h1>Workspace access not granted.</h1><p>Your Cloudflare identity is not an active member of this workspace. Ask the owner to add your exact sign-in email and include it in the Cloudflare Access allow policy.</p><a className="text-link" href="/cdn-cgi/access/logout">Sign out <LogOut size={14}/></a></div></div>;
  return <div className="gate-screen"><div className="gate-card"><div className="gate-icon"><ShieldCheck size={24}/></div><h1>Cloudflare Access is required.</h1><p>This private workspace only accepts identities verified by Cloudflare Access. Protect the Worker in Cloudflare before using CRM or team features.</p><div className="gate-steps"><span>1. Deploy the Worker.</span><span>2. Protect the Worker with Access.</span><span>3. Sign in with your approved email.</span></div><a className="text-link" href="https://developers.cloudflare.com/workers/configuration/cloudflare-access/" target="_blank" rel="noreferrer">Access setup guide <Globe2 size={14}/></a></div></div>;
}

export default function App() {
  const [auth,setAuth]=useState<AppState>('loading');
  const [member,setMember]=useState<Member|null>(null);
  const [section,setSection]=useState('Overview');
  const [businesses,setBusinesses]=useState<Business[]>([]);
  const [services,setServices]=useState<Service[]>([]);
  const [team,setTeam]=useState<TeamMember[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [showBusiness,setShowBusiness]=useState(false);
  const [showMember,setShowMember]=useState(false);
  const [showService,setShowService]=useState(false);
  const [search,setSearch]=useState('');
  const [businessForm,setBusinessForm]=useState({name:'',website_url:'',industry:'Restaurant',city:'Karachi'});
  const [memberForm,setMemberForm]=useState({email:'',display_name:'',role:'operator'});
  const [serviceForm,setServiceForm]=useState({name:'',category:'development',description:'',currency:'PKR',price_min:'',price_max:''});

  async function refreshWorkspace() {
    setLoading(true); setError('');
    try {
      const [leadData,serviceData] = await Promise.all([
        api<{businesses:Business[]}>('/crm/businesses'),
        api<{services:Service[]}>('/services'),
      ]);
      setBusinesses(leadData.businesses);
      setServices(serviceData.services);
      if(member?.role==='owner'||member?.role==='admin') {
        const teamData=await api<{members:TeamMember[]}>('/team/members');
        setTeam(teamData.members);
      }
    } catch(e) { setError(e instanceof Error?e.message:'Could not load workspace data.'); }
    finally { setLoading(false); }
  }

  async function checkAccess() {
    setAuth('loading'); setError('');
    try {
      const result=await api<{state:string;member?:Member}>('/auth/state');
      if(result.state==='bootstrap_required') { setAuth('bootstrap_required'); return; }
      if(result.member) { setMember(result.member); setAuth('ready'); return; }
      setAuth('blocked');
    } catch(e) {
      const msg=e instanceof Error?e.message:'Access unavailable';
      if(msg==='MEMBER_NOT_AUTHORIZED') setAuth('blocked');
      else if(msg==='ACCESS_NOT_CONFIGURED'||msg==='ACCESS_IDENTITY_UNAVAILABLE'||msg==='ACCESS_IDENTITY_INVALID') setAuth('access_required');
      else setAuth('access_required');
      setError(msg);
    }
  }

  useEffect(()=>{ void checkAccess(); },[]);
  useEffect(()=>{ if(auth==='ready') void refreshWorkspace(); },[auth,member?.id]);

  async function bootstrap() {
    setLoading(true); setError('');
    try {
      const result=await api<{member:Member}>('/auth/bootstrap',{method:'POST',body:JSON.stringify({display_name:'Workspace Owner'})});
      setMember(result.member); setAuth('ready');
    } catch(e) { setError(e instanceof Error?e.message:'Owner setup failed.'); }
    finally { setLoading(false); }
  }

  async function saveBusiness(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      await api('/crm/businesses',{method:'POST',body:JSON.stringify(businessForm)});
      setBusinessForm({name:'',website_url:'',industry:'Restaurant',city:'Karachi'});
      setShowBusiness(false); setSuccess('Business added to your CRM.'); await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not add business.'); }
    finally { setLoading(false); }
  }

  async function saveMember(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      await api('/team/members',{method:'POST',body:JSON.stringify(memberForm)});
      setMemberForm({email:'',display_name:'',role:'operator'}); setShowMember(false);
      setSuccess('Member added. Remember to include their email in Cloudflare Access policy.'); await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not add member.'); }
    finally { setLoading(false); }
  }

  async function saveService(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      await api('/services',{method:'POST',body:JSON.stringify({
        name:serviceForm.name,category:serviceForm.category,description:serviceForm.description,
        currency:serviceForm.currency,price_min:serviceForm.price_min===''?null:Number(serviceForm.price_min),
        price_max:serviceForm.price_max===''?null:Number(serviceForm.price_max),
      })});
      setServiceForm({name:'',category:'development',description:'',currency:'PKR',price_min:'',price_max:''});
      setShowService(false); setSuccess('Service saved as draft.'); await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not save service.'); }
    finally { setLoading(false); }
  }

  async function updateStage(id:string,stage:string) {
    setError(''); setSuccess('');
    try { await api('/crm/businesses/'+id,{method:'PATCH',body:JSON.stringify({pipeline_stage:stage})}); await refreshWorkspace(); }
    catch(e) { setError(e instanceof Error?e.message:'Could not update lead.'); }
  }

  async function updateMember(id:string,status:string) {
    setError('');
    try { await api('/team/members/'+id,{method:'PATCH',body:JSON.stringify({status})}); await refreshWorkspace(); }
    catch(e) { setError(e instanceof Error?e.message:'Could not update member.'); }
  }

  if(auth!=='ready') return <AccessGate state={auth} onBootstrap={bootstrap} busy={loading} error={error}/>;

  const myRole=member?.role||'viewer';
  const canManage= myRole==='owner'||myRole==='admin';
  const canManageTeam=myRole==='owner';
  const openLeads=businesses.filter(b=>!['won','lost','suppressed'].includes(b.pipeline_stage)).length;
  const filtered=businesses.filter(b=>{
    const q=search.trim().toLowerCase();
    return !q || [b.name,b.industry,b.city||'',b.domain||''].some(v=>v.toLowerCase().includes(q));
  });

  return <main className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Command size={20}/></div><div><strong>SALES HQ</strong><span>YOUR AI GROWTH DESK</span></div></div>
      <div className="workspace"><span className="workspace-dot"/> OWNER WORKSPACE <span className="chevron">⌄</span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{navigation.map(item=>{
        const Icon=item.icon;
        if(item.name==='Team'&&!canManageTeam) return null;
        return <button type="button" key={item.name} className={section===item.name?'nav-item active':'nav-item'} onClick={()=>{setSection(item.name);setError('');setSuccess('');}}>
          <Icon size={17}/><span>{item.name}</span>
        </button>;
      })}</nav>
      <div className="sidebar-bottom">
        <div className="safety-card"><ShieldCheck size={18}/><div><b>Safety mode active</b><span>Outbound paused</span></div></div>
        <div className="profile"><div className="avatar">{member?.display_name?.slice(0,2).toUpperCase()||'HQ'}</div><div><b>{member?.display_name}</b><span>{member?.role}</span></div></div>
      </div>
    </aside>

    <section className="main-area">
      <header className="topbar">
        <div className="breadcrumb">Workspace <span>/</span> <b>{section}</b></div>
        <div className="top-actions">
          <span className="env-pill"><i/> ACCESS VERIFIED</span>
          <button className="icon-button" aria-label="Refresh" onClick={()=>void refreshWorkspace()}><RefreshCw size={16}/></button>
          <a className="icon-button logout-icon" href="/cdn-cgi/access/logout" aria-label="Sign out"><LogOut size={16}/></a>
        </div>
      </header>

      <div className="page-content">
        <section className="welcome-row">
          <div><div className="eyebrow"><Sparkles size={14}/> AUTONOMOUS SALES OPERATIONS</div><h1>{section}<span className="accent">.</span></h1><p>Welcome back, {member?.display_name}. All external campaigns remain paused until approved.</p></div>
          <div className="date-chip"><CalendarClock size={16}/> KARACHI · PKT</div>
        </section>

        {error&&<div className="inline-alert error"><X size={16}/>{error}</div>}
        {success&&<div className="inline-alert success"><ShieldCheck size={16}/>{success}</div>}

        {section==='Overview'&&<>
          <section className="notice"><div className="notice-icon"><CirclePause size={20}/></div><div><b>Assisted mode · Outbound activity paused</b><span>Research and CRM can be prepared, but no business is contacted automatically.</span></div><span className="notice-tag">SAFE BY DEFAULT</span></section>
          <section className="metrics-grid">
            <Metric label="TOTAL LEADS" value={String(businesses.length)} note="Businesses in your CRM" icon={Users}/>
            <Metric label="OPEN OPPORTUNITIES" value={String(openLeads)} note="Not yet won or closed" icon={Handshake}/>
            <Metric label="SERVICE CATALOG" value={String(services.length)} note="Packages remain drafts" icon={BriefcaseBusiness}/>
            <Metric label="WON REVENUE" value="PKR 0" note="No verified payment yet" icon={ChartNoAxesCombined}/>
          </section>
          <section className="content-grid">
            <article className="panel agents-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR DIGITAL TEAM</div><h2>AI agent roster</h2></div><span className="count-pill">10 ROLES</span></div>
              <div className="agent-grid">{[
                ['ORBIT','Central manager','Coordinates work and approvals'],['SCOUT','Lead discovery','Finds relevant business opportunities'],
                ['LENS','Business research','Reviews public digital presence'],['SIGNAL','Lead qualification','Scores fit and readiness'],
                ['ECHO','Outreach drafts','Prepares transparent message drafts'],['RELAY','Conversations','Organizes replies and human handovers'],
                ['CLOSER','Sales support','Helps progress qualified opportunities'],['PULSE','Follow-ups','Tracks due follow-up tasks'],
                ['STUDIO','Proposals','Prepares scoped quotations'],['BEACON','Analytics','Measures funnel performance'],
              ].map((a,i)=><div className="agent-card" key={a[0]}><div className="agent-card-top"><span className="agent-mark">{String(i+1).padStart(2,'0')}</span><span className="paused"><i/> PAUSED</span></div><b>{a[0]}</b><span className="agent-role">{a[1]}</span><p>{a[2]}</p></div>)}</div>
            </article>
            <div className="right-column">
              <article className="panel campaign-panel"><div className="eyebrow">FIRST CAMPAIGN</div><h2>Restaurant Digital Starter</h2><p>Karachi restaurants and cafes with a verified website opportunity.</p><div className="campaign-meta"><span><Building2 size={15}/> Karachi, Pakistan</span><span><ShieldCheck size={15}/> Owner approval required</span></div><div className="progress-label"><span>Campaign readiness</span><b>PLANNING</b></div><div className="progress-track"><span/></div><div className="panel-foot">No businesses are being contacted.</div></article>
              <article className="panel next-panel"><div className="eyebrow">NEXT CHECKPOINT</div><h2>Implementation progress</h2><ul><li><span className="step-number done">✓</span> Repository and CI</li><li><span className="step-number done">✓</span> D1 database and schema</li><li><span className="step-number done">✓</span> Access identity and RBAC source</li><li><span className="step-number">4</span> Cloudflare Access deployment</li><li><span className="step-number">5</span> Lead discovery and first pilot</li></ul></article>
            </div>
          </section>
        </>}

        {section==='Leads & CRM'&&<section className="panel data-panel">
          <div className="panel-heading"><div><div className="eyebrow">CUSTOMER RELATIONSHIPS</div><h2>Business pipeline</h2><p className="panel-subtitle">{businesses.length} business records · manual and approved-source entries</p></div><button className="primary-button" onClick={()=>setShowBusiness(true)}><Plus size={16}/> Add business</button></div>
          <div className="table-toolbar"><div className="search-field"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search business, industry or city"/></div><button className="secondary-button" onClick={()=>void refreshWorkspace()}><RefreshCw size={15}/> Refresh</button></div>
          {filtered.length===0?<div className="empty-state"><Building2 size={27}/><b>No businesses found</b><span>Add your first prospect manually. Agents are still paused.</span></div>:<div className="table-scroll"><table className="data-table"><thead><tr><th>BUSINESS</th><th>INDUSTRY</th><th>LOCATION</th><th>STAGE</th><th>PRIORITY</th></tr></thead><tbody>{filtered.map(b=><tr key={b.id}><td><b>{b.name}</b><span>{b.domain||'No website added'}</span></td><td>{b.industry}</td><td>{b.city||'—'}</td><td><select value={b.pipeline_stage} onChange={e=>void updateStage(b.id,e.target.value)} disabled={myRole==='viewer'}>{['new','researched','qualified','approval','contacted','interested','proposal','won','lost','suppressed'].map(s=><option value={s} key={s}>{s.replace('_',' ')}</option>)}</select></td><td><span className={'priority '+b.priority}>{b.priority}</span></td></tr>)}</tbody></table></div>}
        </section>}

        {section==='Services'&&<section className="panel data-panel"><div className="panel-heading"><div><div className="eyebrow">WHAT YOUR AGENCY SELLS</div><h2>Service catalog</h2><p className="panel-subtitle">All new services are saved as drafts until reviewed.</p></div>{canManage&&<button className="primary-button" onClick={()=>setShowService(true)}><Plus size={16}/> Add service</button>}</div><div className="service-grid">{services.map(s=><article className="service-card" key={s.id}><div className="service-top"><span className="service-icon"><BriefcaseBusiness size={17}/></span><span className={'status-chip '+s.status}>{s.status}</span></div><h3>{s.name}</h3><p>{s.description}</p><span className="service-category">{s.category}</span></article>)}</div></section>}

        {section==='Team'&&canManageTeam&&<section className="panel data-panel"><div className="panel-heading"><div><div className="eyebrow">WORKSPACE ACCESS</div><h2>Team members</h2><p className="panel-subtitle">Cloudflare Access verifies identity; this list controls app permissions.</p></div><button className="primary-button" onClick={()=>setShowMember(true)}><Plus size={16}/> Add member</button></div><div className="table-scroll"><table className="data-table"><thead><tr><th>MEMBER</th><th>ROLE</th><th>STATUS</th><th>ACCESS</th></tr></thead><tbody>{team.map(t=><tr key={t.id}><td><b>{t.display_name}</b><span>{t.email}</span></td><td>{t.role}</td><td><span className={'status-chip '+t.status}>{t.status}</span></td><td>{t.role==='owner'?<span className="muted">Protected</span>:<button className="text-button" onClick={()=>void updateMember(t.id,t.status==='active'?'disabled':'active')}>{t.status==='active'?'Disable':'Activate'}</button>}</td></tr>)}</tbody></table></div><div className="panel-foot access-note"><ShieldCheck size={15}/> New members must also be included in the Worker's Cloudflare Access allow policy.</div></section>}

        {!['Overview','Leads & CRM','Services','Team'].includes(section)&&<section className="panel empty-state future-panel"><Bot size={30}/><h2>{section} module</h2><p>This module is scheduled for a later roadmap phase. It is not running in the background.</p><span className="status-chip draft">NOT ACTIVE</span></section>}

        <footer><span><Command size={14}/> AUTONOMOUS SALES HQ</span><span>FREE-FIRST · ACCESS-PROTECTED · HUMAN-SUPERVISED</span><span>PHASE 2</span></footer>
      </div>
    </section>

    {showBusiness&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowBusiness(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="business-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">NEW CRM RECORD</div><h2 id="business-title">Add a business</h2></div><button className="icon-button" onClick={()=>setShowBusiness(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveBusiness} className="stack-form"><label>Business name<input required minLength={2} value={businessForm.name} onChange={e=>setBusinessForm({...businessForm,name:e.target.value})}/></label><label>Website (optional)<input value={businessForm.website_url} onChange={e=>setBusinessForm({...businessForm,website_url:e.target.value})} placeholder="https://example.com"/></label><div className="form-row"><label>Industry<input required value={businessForm.industry} onChange={e=>setBusinessForm({...businessForm,industry:e.target.value})}/></label><label>City<input value={businessForm.city} onChange={e=>setBusinessForm({...businessForm,city:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowBusiness(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Save business'}</button></div></form></section></div>}

    {showMember&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowMember(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="member-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">TEAM ACCESS</div><h2 id="member-title">Add a member</h2></div><button className="icon-button" onClick={()=>setShowMember(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveMember} className="stack-form"><label>Full name<input required value={memberForm.display_name} onChange={e=>setMemberForm({...memberForm,display_name:e.target.value})}/></label><label>Email<input type="email" required value={memberForm.email} onChange={e=>setMemberForm({...memberForm,email:e.target.value})}/></label><label>Role<select value={memberForm.role} onChange={e=>setMemberForm({...memberForm,role:e.target.value})}><option value="operator">Operator</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label><p className="form-hint">After saving, include this exact email in the Cloudflare Access allow policy.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowMember(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Add member'}</button></div></form></section></div>}

    {showService&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowService(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="service-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">SERVICE CATALOG</div><h2 id="service-title">Add a service</h2></div><button className="icon-button" onClick={()=>setShowService(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveService} className="stack-form"><label>Service name<input required value={serviceForm.name} onChange={e=>setServiceForm({...serviceForm,name:e.target.value})}/></label><label>Category<select value={serviceForm.category} onChange={e=>setServiceForm({...serviceForm,category:e.target.value})}><option value="development">Development</option><option value="automation">Automation</option><option value="creative">Creative</option><option value="marketing">Marketing</option></select></label><label>Description<textarea value={serviceForm.description} onChange={e=>setServiceForm({...serviceForm,description:e.target.value})}/></label><div className="form-row"><label>Minimum price<input type="number" min="0" value={serviceForm.price_min} onChange={e=>setServiceForm({...serviceForm,price_min:e.target.value})}/></label><label>Maximum price<input type="number" min="0" value={serviceForm.price_max} onChange={e=>setServiceForm({...serviceForm,price_max:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowService(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Save draft'}</button></div></form></section></div>}
  </main>;
}
