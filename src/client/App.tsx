import {
  Activity, Bot, Building2, CalendarClock, ChartNoAxesCombined,
  CirclePause, Command, Compass, FileText, Gauge, Handshake,
  Inbox, Layers3, Search, ShieldCheck, Sparkles, Users, Zap,
} from 'lucide-react';

const agents = [
  ['ORBIT', 'Central manager', 'Coordinates work and approvals'],
  ['SCOUT', 'Lead discovery', 'Finds relevant business opportunities'],
  ['LENS', 'Business research', 'Reviews public digital presence'],
  ['SIGNAL', 'Lead qualification', 'Scores fit and readiness'],
  ['ECHO', 'Outreach drafts', 'Prepares clear, relevant messages'],
  ['RELAY', 'Conversations', 'Organizes replies and handovers'],
  ['CLOSER', 'Sales support', 'Helps progress qualified opportunities'],
  ['PULSE', 'Follow-ups', 'Tracks due follow-up tasks'],
  ['STUDIO', 'Proposals', 'Prepares scoped quotations'],
  ['BEACON', 'Analytics', 'Measures funnel performance'],
] as const;

const navigation = [
  ['Overview', Gauge],
  ['AI Agents', Bot],
  ['Lead Finder', Compass],
  ['CRM Pipeline', Layers3],
  ['Conversations', Inbox],
  ['Campaigns', Zap],
  ['Proposals', FileText],
  ['Analytics', ChartNoAxesCombined],
  ['Compliance', ShieldCheck],
] as const;

function Metric({ label, value, note, icon: Icon }: {
  label: string; value: string; note: string; icon: typeof Users;
}) {
  return <article className="metric-card">
    <div className="metric-top"><span>{label}</span><Icon size={17} /></div>
    <div className="metric-value">{value}</div>
    <div className="metric-note">{note}</div>
  </article>;
}

export default function App() {
  return <main className="shell">
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Command size={20} /></div>
        <div><strong>SALES HQ</strong><span>YOUR AI GROWTH DESK</span></div>
      </div>
      <div className="workspace"><span className="workspace-dot" /> OWNER WORKSPACE <span className="chevron">⌄</span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{navigation.map(([name, Icon], index) =>
        <a className={index === 0 ? 'nav-item active' : 'nav-item'} href="#" key={name}>
          <Icon size={17} /><span>{name}</span>
        </a>
      )}</nav>
      <div className="sidebar-bottom">
        <div className="safety-card"><ShieldCheck size={18} /><div><b>Safety mode active</b><span>Outbound paused</span></div></div>
        <div className="profile"><div className="avatar">SA</div><div><b>Agency owner</b><span>Administrator</span></div></div>
      </div>
    </aside>

    <section className="main-area">
      <header className="topbar">
        <div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div>
        <div className="top-actions">
          <span className="env-pill"><i /> FOUNDATION PREVIEW</span>
          <button className="icon-button" aria-label="Search"><Search size={17} /></button>
          <button className="icon-button" aria-label="Activity"><Activity size={17} /></button>
          <div className="avatar small">SA</div>
        </div>
      </header>

      <div className="page-content">
        <section className="welcome-row">
          <div>
            <div className="eyebrow"><Sparkles size={14} /> AUTONOMOUS SALES OPERATIONS</div>
            <h1>Good morning<span className="accent">.</span></h1>
            <p>Your command center is ready. Your agents remain paused until setup is complete.</p>
          </div>
          <div className="date-chip"><CalendarClock size={16} /> KARACHI · PKT</div>
        </section>

        <section className="notice">
          <div className="notice-icon"><CirclePause size={20} /></div>
          <div><b>Assisted mode · Outbound activity paused</b>
            <span>Verify your agency details, approved sources and channel permissions before enabling a campaign.</span>
          </div>
          <span className="notice-tag">SAFE BY DEFAULT</span>
        </section>

        <section className="metrics-grid">
          <Metric label="TOTAL LEADS" value="0" note="No records imported yet" icon={Users} />
          <Metric label="QUALIFIED" value="0" note="Awaiting research setup" icon={Search} />
          <Metric label="OPEN OPPORTUNITIES" value="0" note="No active pipeline items" icon={Handshake} />
          <Metric label="WON REVENUE" value="PKR 0" note="First-sale milestone ahead" icon={ChartNoAxesCombined} />
        </section>

        <section className="content-grid">
          <article className="panel agents-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">YOUR DIGITAL TEAM</div><h2>AI agent roster</h2></div>
              <span className="count-pill">10 ROLES</span>
            </div>
            <div className="agent-grid">{agents.map(([name, role, task], index) =>
              <div className="agent-card" key={name}>
                <div className="agent-card-top"><span className="agent-mark">{String(index + 1).padStart(2, '0')}</span><span className="paused"><i /> PAUSED</span></div>
                <b>{name}</b><span className="agent-role">{role}</span><p>{task}</p>
              </div>
            )}</div>
          </article>

          <div className="right-column">
            <article className="panel campaign-panel">
              <div className="eyebrow">FIRST CAMPAIGN</div>
              <h2>Restaurant Digital Starter</h2>
              <p>Karachi restaurants and cafes with a clear, researched website opportunity.</p>
              <div className="campaign-meta">
                <span><Building2 size={15} /> Karachi, Pakistan</span>
                <span><ShieldCheck size={15} /> Owner approval required</span>
              </div>
              <div className="progress-label"><span>Campaign readiness</span><b>PLANNING</b></div>
              <div className="progress-track"><span /></div>
              <div className="panel-foot">No businesses are being contacted.</div>
            </article>
            <article className="panel next-panel">
              <div className="eyebrow">NEXT CHECKPOINT</div><h2>Complete the foundation</h2>
              <ul>
                <li><span className="step-number done">✓</span> Repository connected</li>
                <li><span className="step-number">2</span> Build and CI verification</li>
                <li><span className="step-number">3</span> Authentication and owner profile</li>
                <li><span className="step-number">4</span> CRM and lead source setup</li>
                <li><span className="step-number">5</span> First approved pilot outreach</li>
              </ul>
            </article>
          </div>
        </section>

        <footer>
          <span><Command size={14} /> AUTONOMOUS SALES HQ</span>
          <span>FREE-FIRST · HUMAN-SUPERVISED · BUILT FOR TRUST</span>
          <span>PHASE 1 FOUNDATION</span>
        </footer>
      </div>
    </section>
  </main>;
}