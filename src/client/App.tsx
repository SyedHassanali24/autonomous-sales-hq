import { useEffect, useState, type FormEvent } from 'react';
import { BUSINESS_CSV_TEMPLATE, parseBusinessCsv } from '../shared/csv';
import { validateProposalInput } from '../shared/proposals';
import { validateDiscoveryInput } from '../shared/discovery';
import { contactSupportsPermissionChannel } from '../shared/permissions';
import { buildFieldVisitCard, selectLatestFieldVisitInspection } from '../shared/fieldVisitCard';
import { formatKarachiDateTimeLocal, parseKarachiDateTimeLocal } from '../shared/karachiDateTime';
import { canViewDemoLab } from '../shared/roleAccess';
import { isScoutOverpassRegistryUrl, SCOUT_OSM_ATTRIBUTION_URL } from '../shared/scoutOverpass';
import HarbourTableDemo from './HarbourTableDemo';
import {
  Activity, Bot, Building2, CalendarClock, ChartNoAxesCombined,
  CirclePause, Command, Compass, FileText, Gauge, Handshake, MessageCircle,
  Inbox, Layers3, LogOut, Plus, Search, ShieldCheck, Sparkles, MonitorPlay,
  Users, Zap, X, RefreshCw, LockKeyhole, Globe2, BriefcaseBusiness, Settings,
} from 'lucide-react';

type Member = { id:string; email:string; display_name:string; role:'owner'|'admin'|'operator'|'viewer'; status:'active'|'disabled' };
type AgencyProfile = { id:number; display_name:string; legal_name:string|null; website_url:string|null; business_email:string|null; business_phone:string|null; country_code:string; timezone:string; identity_verified:number; updated_at:string };
type Business = { id:string; name:string; website_url:string|null; domain:string|null; industry:string; city:string|null; pipeline_stage:string; priority:string; score:number|null };
type Service = { id:string; name:string; category:string; status:string; description:string; currency:string; price_min:number|null; price_max:number|null };
type ServicePackage = { id:string; service_id:string; name:string; description:string; scope_json:string; price_minor:number; currency:string; status:string; delivery_days_min:number|null; delivery_days_max:number|null };
type RegistrySource = { id:string; name:string; base_url:string; source_type:string; terms_url:string|null; access_method:string; status:'under_review'|'approved'|'blocked'; automation_allowed:number; adapter_id:string|null; adapter_enabled:number; rate_limit_per_minute:number; daily_limit:number; review_notes:string|null; url_validation_error:boolean };
type ScoutCandidate = { id:string; source_id:string; provider_id:string; name:string; amenity:'restaurant'|'cafe'; cuisine:string|null; street:string|null; suburb:string|null; postcode:string|null; website_url:string|null; latitude:number; longitude:number; source_url:string; review_status:'unverified'|'verified'|'rejected'; imported_business_id:string|null; last_seen_at:string };
type ScoutRun = { id:string; source_id:string; adapter_id:string; requested_at:string; finished_at:string|null; status:'running'|'succeeded'|'failed'|'cancelled'; http_status:number|null; response_bytes:number; candidate_count:number; rejected_count:number; error_code:string|null };
type BusinessDeletionPreview = {
  business:{id:string;name:string};
  counts:{contacts:number;contact_permissions:number;sources:number;lead_scores:number;lead_events:number;conversations:number;messages:number;discovery_records:number;proposals:number;deals:number;campaign_leads:number;import_batches:number;possible_agent_tasks:number;possible_agent_runs:number;possible_approvals:number;business_audit_events:number};
  protected_financial_records:number;
  deletion_supported:false;
  manual_review_required:true;
  notes:string[];
};
type TeamMember = Member & { created_at:string };
type Contact = { id:string; display_name:string|null; role_title:string|null; business_email:string|null; business_phone:string|null; public_source_url:string|null };
type LensWebsiteInspection = { fetched_at:string; requested_url:string; final_url:string; http_status:number; title:string|null; description:string|null; canonical_url:string|null; headings:string[]; has_mobile_viewport:boolean; has_structured_data:boolean; has_open_graph?:{title:boolean;description:boolean;image:boolean}; h1_count?:number; image_count?:number; images_without_alt?:number; has_contact_link:boolean; has_whatsapp_link:boolean; social_platforms:string[]; noindex:boolean; page_bytes:number; warnings:string[]; observations?:string[] };
type LensReviewBrief = { kind:'internal_lens_review_brief'; generated_at:string; business_name:string; source_id:string; source_url:string; inspected_at:string; page_title:string|null; findings:{code:string;observation:string;validation_question:string;discussion_area:string}[]; review_questions:string[]; safeguards:string[]; no_customer_message_created:true; no_score_or_priority_changed:true };
type BusinessSource = { id:string; source_url:string; source_name:string; collection_method:string; evidence_summary:string|null; status:string; captured_at:string; review_note?:string|null; reviewed_at?:string|null; latest_lens_inspection_json?:string|null; latest_lens_review_brief_json?:string|null };
type PermissionRecord = { id:string; contact_id:string; channel:string; purpose:string; status:string; evidence_ref:string; captured_at:string; expires_at:string|null; revoked_at:string|null };
type ContactSuppression = { id:string; contact_id:string|null; contact_name:string|null; business_name:string|null; contact_fingerprint:string; channel:string; reason:string; created_at:string };
type Deal = { id:string; business_id:string; proposal_id:string|null; status:string; value_minor:number; currency:string; paid_at:string|null; customer_acceptance_ref:string|null; payment_evidence_ref:string|null; verification_status:string; verified_by_member_id:string|null; verified_at:string|null; created_at:string };
type DiscoveryRecord = { id:string; interaction_date:string; interaction_type:string; decision_maker_status:string; interest_level:string; existing_digital_setup:string; confirmed_need:string; requested_scope:string; timeline:string; budget_context:string; proposal_requested:number; proposal_request_evidence:string; next_step:string; follow_up_on:string|null; created_at:string };
type CloserSummary = {
  basis:'recorded_customer_discovery';
  interaction_date:string;
  qualification:'not_qualified'|'needs_clarification'|'discovery_recorded';
  recorded_facts:{
    decision_maker_status:string; interest_level:string; confirmed_need:string; requested_scope:string;
    timeline:string; budget_context:string; proposal_requested:boolean; proposal_request_evidence:string;
  };
  next_step:string;
  follow_up_on:string|null;
  suggestions:string[];
  limitations:string[];
};
type Proposal = { id:string; business_id:string; business_name:string; status:string; currency:string; total_minor:number; scope_json:string; proposal_title:string; valid_until:string|null; delivery_days_min:number|null; delivery_days_max:number|null; payment_terms:string; tax_treatment_note:string; tax_evidence_ref:string; assumptions_json:string; exclusions_json:string; customer_request_evidence:string; internal_only:number; approval_note:string; approved_at:string|null; package_name:string|null };
type ProposalRequest = { discovery_record_id:string; business_id:string; business_name:string; interaction_date:string; confirmed_need:string; requested_scope:string; proposal_request_evidence:string; timeline:string; budget_context:string };
type ProposalPackage = { service_package_id:string; service_id:string; name:string; description:string; scope_json:string; price_minor:number; currency:string; delivery_days_min:number|null; delivery_days_max:number|null; service_name:string };

type FieldVisitLog = {id:string;visit_date:string;outcome:string;notes:string;next_step:string;created_at:string};
type BusinessDetail = { business:Business; contacts:Contact[]; sources:BusinessSource[]; events:{id:string;event_type:string;payload_json:string;created_at:string}[]; permissions:PermissionRecord[]; deals:Deal[]; discoveries:DiscoveryRecord[]; field_visits?:FieldVisitLog[]; closer_summary?:CloserSummary|null; latest_score:{score:number;priority:string;factors_json:string;explanation:string}|null };
type Overview = {total_businesses:number;qualified_businesses:number;open_opportunities:number;verified_revenue:{PKR_minor:number;PKR_deals:number;USD_minor:number;USD_deals:number};pending_payment_deals:number;active_services:number};
type Agent = { id:string; name:string; role:string; description:string; enabled:number; status:string; timezone:string; schedule_json:string; quota_json:string };
type AgentTask = { id:string; agent_id:string; agent_name:string; task_type:string; status:string; priority:number; result_summary:string; run_after:string; attempts:number; max_attempts:number; completed_at:string|null };
type SchedulerStatus = { globally_paused:boolean; enabled_agents:number; queued:number; running:number; succeeded:number; failed:number; mode:string; cron_interval_minutes:number };
type OrbitReport = {
  generated_at:string;
  dependency_blocked:number;
  invalid_dependency_declarations:number;
  items:{
    task_id:string;agent_name:string;task_type:string;status:string;attention_flags:string[];
    dependency_blockers:{task_id:string;status:string;self_reference:boolean}[];
    dependency_validation_error:string|null;
  }[];
};
type OrbitHandoffApproval = {
  id:string;
  parent_task_id:string;
  parent_task_type:string;
  parent_agent_name:string;
  status:string;
  target_agent_id:string|null;
  target_agent_name:string|null;
  target_role:string|null;
  task_type:string|null;
  target_enabled:number|null;
  target_agent_status:string|null;
  child_task_id:string|null;
  child_task_status:string|null;
  requested_at:string;
  decided_at:string|null;
  decision_reason:string|null;
};
type RelayMessage = { message_id:string;conversation_id:string;direction:string;body:string;created_at:string;channel:string;conversation_status:string;business_id:string;business_name:string;contact_id:string|null;contact_name:string|null };
type PulseReport = {
  as_of:string; total:number; upcoming:number; due_today:number; overdue:number; reviewed:number;
  reminders:{discovery_record_id:string;business_id:string;business_name:string;interaction_date:string;next_step:string;follow_up_on:string;reviewed_at:string|null;status:'upcoming'|'due_today'|'overdue'}[];
  notes:string[];
};
type BeaconReport = {
  generated_at:string;
  businesses:{total:number;by_stage:{stage:string;total:number}[]};
  discovery_records:{total:number};
  proposals:{by_status:{status:string;total:number}[]};
  deals:{by_status_and_verification:{status:string;verification_status:string;total:number}[];verified_revenue:{currency:string;total_minor:number;deals:number}[]};
  execution:{tasks_by_status:{status:string;total:number}[];agent_runs_by_status:{status:string;total:number}[]};
  agents:{total:number;enabled:number};
  catalog:{active_services:number;active_packages:number};
  first_sale:{
    setup:{legal_name_present:boolean;legal_identity_verified:boolean;active_services:number;active_packages:number};
    milestones:{confirmed_discoveries:number;proposals_created:number;accepted_projects:number;verified_paid_deals:number};
  };
  notes:string[];
};
type ImportBatch = { id:string; file_name:string; source_description:string|null; total_rows:number; created_rows:number; duplicate_rows:number; invalid_rows:number; created_at:string };
type PreviewBeaconRunReport = {
  task_id:string;
  status:string;
  attempts:number;
  completed_at:string|null;
  ai_calls:number;
  outbound_messages:number;
  task_verified:boolean;
  safety_restored:boolean;
};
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

function parseLensInspection(raw:string|null|undefined):LensWebsiteInspection|null {
  if(!raw) return null;
  try {
    const value=JSON.parse(raw) as {inspection?:Partial<LensWebsiteInspection>};
    const report=value?.inspection;
    if(!report || typeof report.title==='undefined' || typeof report.fetched_at!=='string' ||
      typeof report.has_mobile_viewport!=='boolean' || typeof report.has_structured_data!=='boolean' ||
      typeof report.has_contact_link!=='boolean' || typeof report.has_whatsapp_link!=='boolean' ||
      !Array.isArray(report.headings) || !Array.isArray(report.social_platforms)) return null;
    return report as LensWebsiteInspection;
  } catch { return null; }
}
function parseLensReviewBrief(raw:string|null|undefined):LensReviewBrief|null {
  if(!raw) return null;
  try {
    const value=JSON.parse(raw) as LensReviewBrief;
    return value?.kind==='internal_lens_review_brief' && Array.isArray(value.findings) ? value : null;
  } catch { return null; }
}
function lensEvidenceSummary(report:LensWebsiteInspection):string {
  const facts=[
    report.title?('Page title: '+report.title):'',
    report.description?('Meta description: '+report.description):'',
    ...report.headings.slice(0,4).map((heading)=>'Heading: '+heading),
    'Mobile viewport: '+(report.has_mobile_viewport?'present':'not found'),
    'Open Graph tags: '+(report.has_open_graph?Object.values(report.has_open_graph).filter(Boolean).length+'/3 present':'not measured in this saved snapshot'),
    'Images without alt text: '+(report.images_without_alt!==undefined&&report.image_count!==undefined?report.images_without_alt+'/'+report.image_count:'not measured in this saved snapshot'),
    'H1 headings: '+report.h1_count,
    'Structured data: '+(report.has_structured_data?'present':'not found'),
    'Contact link: '+(report.has_contact_link?'present':'not found'),
    'WhatsApp link: '+(report.has_whatsapp_link?'present':'not found'),
  ].filter(Boolean);
  return ('Owner-review draft from one public page: '+facts.join('; ')).slice(0,1900);
}

function hasApprovedLensRegistryMatch(source:BusinessSource, registrySources:RegistrySource[]):boolean {
  try {
    const target=new URL(source.source_url);
    return registrySources.some(item=>{
      if(item.source_type!=='official_website'||item.access_method!=='manual_research'||item.status!=='approved'||
        item.automation_allowed!==0||!item.terms_url||item.url_validation_error) return false;
      const base=new URL(item.base_url);
      if(target.protocol!=='https:'||base.protocol!=='https:'||target.username||target.password||base.username||base.password) return false;
      if((target.port&&target.port!=='443')||(base.port&&base.port!=='443')||target.hostname!==base.hostname) return false;
      const basePath=base.pathname==='/'?'':base.pathname;
      return !basePath||basePath==='/'||target.pathname===basePath||target.pathname.startsWith(basePath+'/');
    });
  } catch { return false; }
}

function safeWakeTime(scheduleJson:string):string {
  try { const value=JSON.parse(scheduleJson||'{}') as {wake_time?:string}; return value.wake_time||'09:00'; } catch { return '09:00'; }
}

function agentTaskSummary(task:AgentTask):string { return task.result_summary || 'Internal task result saved'; }

function newProposalForm() {
  return {
    discovery_record_id:'',
    service_package_id:'',
    proposal_title:'',
    valid_until:'',
    payment_terms:'',
    tax_treatment_note:'Tax classification and applicable SST treatment must be confirmed before customer issue.',
    scope_items:'',
    exclusions:'',
    assumptions:'',
  };
}

function proposalSnapshot(scopeJson:string):{scope?:string[];exclusions?:string[];assumptions?:string[]} {
  try {
    const value=JSON.parse(scopeJson) as {scope?:unknown;exclusions?:unknown;assumptions?:unknown};
    return {
      scope:Array.isArray(value.scope)?value.scope.filter((item):item is string=>typeof item==='string'):[],
      exclusions:Array.isArray(value.exclusions)?value.exclusions.filter((item):item is string=>typeof item==='string'):[],
      assumptions:Array.isArray(value.assumptions)?value.assumptions.filter((item):item is string=>typeof item==='string'):[],
    };
  } catch { return {}; }
}

function karachiToday():string {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  return parts.find(part=>part.type==='year')!.value+'-'+parts.find(part=>part.type==='month')!.value+'-'+parts.find(part=>part.type==='day')!.value;
}

function newDiscoveryForm() {
  const date=karachiToday();
  return {
    interaction_date:date,
    interaction_type:'in_person',
    decision_maker_status:'unknown',
    interest_level:'unclear',
    existing_digital_setup:'',
    confirmed_need:'',
    requested_scope:'',
    timeline:'',
    budget_context:'',
    proposal_requested:false,
    proposal_request_evidence:'',
    next_step:'',
    follow_up_on:'',
  };
}

function newFieldVisitForm() {
  return {
    visit_date:karachiToday(),
    outcome:'owner_unavailable',
    notes:'',
    next_step:'',
  };
}


const projectWorkItems = [
  {id:'access',title:'Protected sign-in & team roles',group:'SECURITY',status:'done',detail:'Cloudflare Access identity, owner/admin/operator/viewer permissions and protected workspace routes.',owner:'Implemented in candidate; live app already uses Access protection.',destination:'Settings'},
  {id:'crm',title:'Business CRM & sales pipeline',group:'SALES',status:'done',detail:'Business profiles, stages, duplicate handling, manual CSV import provenance and activity history.',owner:'Ready for owner-provided or independently sourced records.',destination:'Leads & CRM'},
  {id:'services',title:'Services, packages & pricing',group:'CATALOG',status:'done',detail:'Service catalog and scoped packages with prices, currency and delivery windows.',owner:'Draft catalog entries still need final commercial approval.',destination:'Services'},
  {id:'research',title:'SCOUT, LENS & SIGNAL research tools',group:'RESEARCH',status:'done',detail:'Source registry controls, bounded SCOUT adapter, one-page LENS inspection and evidence-based qualification.',owner:'Automation is paused; candidate records require separate evidence review.',destination:'Leads & CRM'},
  {id:'discovery',title:'Customer discovery & field visit records',group:'SALES',status:'done',detail:'Record actual meetings, visit outcomes, confirmed needs, scope, decision-maker status and agreed follow-up dates.',owner:'Only real customer-confirmed facts should be entered.',destination:'Leads & CRM'},
  {id:'permission',title:'Permission, suppression & manual conversations',group:'CUSTOMER SAFETY',status:'done',detail:'Purpose/channel-specific permission records, opt-out suppression, RELAY inbound capture and ECHO internal drafts.',owner:'No email or WhatsApp sending is enabled.',destination:'Conversations'},
  {id:'sales',title:'Proposals, tax evidence & payment checks',group:'SALES',status:'done',detail:'Proposal packages, Owner approval, tax treatment evidence, written acceptance and cleared-payment verification.',owner:'Agency identity and tax evidence must be confirmed before real quotes.',destination:'Proposals'},
  {id:'agents',title:'10-role internal agent engine',group:'OPERATIONS',status:'done',detail:'ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON controls, scheduler, task monitor and STOP ALL.',owner:'All agents remain paused; no AI calls or outbound actions.',destination:'AI Agents'},
  {id:'reports',title:'Analytics, reminders & queue diagnostics',group:'REPORTING',status:'done',detail:'BEACON funnel/revenue summaries, PULSE due-date view, ORBIT dependency diagnostics and audited handoff approvals.',owner:'Live records appear as workspace data is added.',destination:'Analytics'},
  {id:'demolab',title:'Harbour Table demonstration website',group:'DEMO',status:'done',detail:'Fictional restaurant website with menu/category filters and responsive layout for product demonstration.',owner:'Demo content only; not a real customer or active campaign.',destination:'Demo Lab'},
  {id:'projectgui',title:'Project Status progress GUI',group:'OWNER VIEW',status:'done',detail:'Owner dashboard with module cards, live workspace counters, safety state, work checklist and release gates.',owner:'Added to candidate branch; not yet on the live Preview deployment.',destination:'Project Status'},
  {id:'clientjourney',title:'Guided client journey prototype',group:'CLIENT EXPERIENCE',status:'partial',detail:'Owner/admin-only one-question-at-a-time intake preview with a copyable discovery brief and rule-based service/deliverable suggestion; not public, persisted or connected to an AI provider.',owner:'Next: separate public intake route, server-side consent, privacy/retention controls, secure enquiry storage and human review.',destination:'Client Journey Studio'},
  {id:'previewconfig',title:'Preview environment & database isolation',group:'RELEASE',status:'partial',detail:'Separate Preview D1, Access audience and rate-limit namespaces; Preview schema ledger 0001–0011 is present.',owner:'Candidate application code is not deployed to Preview. The last confirmed app deployment is older.',destination:'Project Status'},
  {id:'identity',title:'Agency legal identity & tax evidence',group:'OWNER INPUT',status:'partial',detail:'Brandwala display profile is configured, but legal-name evidence, mailbox/phone ownership and professional tax basis are not fully attested.',owner:'Owner must provide exact official records; never invent a registration or tax status.',destination:'Settings'},
  {id:'pilotdata',title:'First verified pilot businesses & discovery records',group:'PILOT SETUP',status:'partial',detail:'Manual prospect research notes and source controls exist; a production-ready, verified lead and customer-discovery dataset is not complete.',owner:'Owner review and evidence-based entry are required; no contact has been made.',destination:'Leads & CRM'},
  {id:'ci',title:'Latest candidate CI & regression suite',group:'QUALITY',status:'done',detail:'Exact runtime-candidate CI passed: 82/82 test files, 701/701 tests, zero dependency vulnerabilities, type-check, Worker build and D1 integration tests.',owner:'Passed on runtime/status-board candidate 5856e688; any later runtime code change needs a fresh exact-head run.',destination:'Project Status'},
  {id:'review',title:'Independent human review of complete PR',group:'RELEASE GATE',status:'remaining',detail:'A non-author human reviewer must inspect the full current PR diff and submit APPROVED on the exact current commit.',owner:'No independent review is recorded yet.',destination:'Project Status'},
  {id:'branchprotection',title:'Verify main branch protection',group:'RELEASE GATE',status:'remaining',detail:'Confirm required PR review, latest-push approval, quality check, conversation resolution and force-push/deletion restrictions.',owner:'Owner-side verification is required; connected integration could not read classic branch protection.',destination:'Project Status'},
  {id:'browserqa',title:'Owner, non-owner & responsive browser QA',group:'QUALITY',status:'remaining',detail:'Sign in as Owner and permitted non-Owner, test denied access, all main screens, desktop/tablet/mobile layouts and key forms.',owner:'Must be checked against the newly deployed isolated Preview candidate.',destination:'Project Status'},
  {id:'previewrelease',title:'Approve and deploy current candidate to Preview',group:'RELEASE GATE',status:'remaining',detail:'Use the exact current PR SHA, explicit Owner approval and separate confirmations of Preview migration ledger/schema. Then inspect the deployed build.',owner:'No Preview deploy is approved or performed yet.',destination:'Project Status'},
  {id:'reviewfindings',title:'Resolve review findings & obtain final CI pass',group:'QUALITY',status:'remaining',detail:'Fix any findings from the independent reviewer and ensure the final exact-head CI is green after the last change.',owner:'Any code change resets the exact-head review/CI check.',destination:'Project Status'},
  {id:'prodmigrations',title:'Production migration and release approval',group:'PRODUCTION',status:'remaining',detail:'After review and merge authorization, separately approve and verify Production migrations 0010/0011, exact merged commit and deployment readiness.',owner:'Production remains on migrations 0001–0009; no migration or deployment has been run.',destination:'Project Status'},
  {id:'launch',title:'Owner sign-off for live pilot operations',group:'PILOT',status:'remaining',detail:'Approve final pricing, service scope, actual source evidence, customer permissions, manual workflows and any future campaign policy.',owner:'Outbound remains OFF until separately approved; no customer outreach.',destination:'Project Status'},
] as const;

const navigation = [
  { name:'Overview', icon:Gauge },
  { name:'Project Status', icon:ShieldCheck },
  { name:'Client Journey Studio', icon:MessageCircle },
  { name:'Leads & CRM', icon:Layers3 },
  { name:'Services', icon:BriefcaseBusiness },
  { name:'AI Agents', icon:Bot },
  { name:'Conversations', icon:Inbox },
  { name:'Campaigns', icon:Zap },
  { name:'Proposals', icon:FileText },
  { name:'Follow-ups', icon:CalendarClock },
  { name:'Analytics', icon:ChartNoAxesCombined },
  { name:'Demo Lab', icon:MonitorPlay },
  { name:'Team', icon:Users },
  { name:'Compliance', icon:ShieldCheck },
  { name:'Settings', icon:Settings },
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

function buildJourneyPlan(goal:string):{service:string;outcome:string;deliverables:string[];reviewNotes:string[]} {
  if(goal.includes('website')) return {
    service:'Website Launch & Conversion Setup',
    outcome:'Give customers a clear, trustworthy place to understand the business and make an enquiry.',
    deliverables:['Page structure and content outline','Responsive website concept','Clear call-to-action and contact path','Basic technical SEO and launch QA'],
    reviewNotes:['Confirm required pages, languages and content ownership.','Confirm domain, hosting and any third-party integrations before final quotation.'],
  };
  if(goal.includes('Google')) return {
    service:'SEO Foundations & Local Visibility',
    outcome:'Improve how customers discover the business and understand its services through search.',
    deliverables:['Technical and on-page SEO review','Search intent and keyword opportunity plan','Priority page improvements','Measurement and reporting setup'],
    reviewNotes:['Confirm target service areas and priority services.','No ranking position or revenue outcome is guaranteed.'],
  };
  if(goal.includes('automatically')) return {
    service:'Business AI Assistant & Customer Handoff',
    outcome:'Help customers get useful answers quickly while routing uncertain or sensitive questions to a person.',
    deliverables:['FAQ and knowledge-base structure','Conversation flow and escalation rules','Website chat experience concept','Safety and handoff test checklist'],
    reviewNotes:['Confirm approved knowledge sources and prohibited answers.','Confirm supported channels and human response ownership.'],
  };
  if(goal.includes('branding')||goal.includes('graphics')) return {
    service:'Brand Identity & Creative Assets',
    outcome:'Create a consistent visual presentation across the business touchpoints customers see.',
    deliverables:['Visual direction and reference board','Core social and campaign graphic concepts','Typography and colour guidance','Export and usage handover checklist'],
    reviewNotes:['Confirm existing logo/source files and brand usage rights.','Confirm required formats, sizes and number of revisions.'],
  };
  if(goal.includes('sell products')) return {
    service:'E-commerce Store Setup',
    outcome:'Help customers browse products and place orders through a clear online shopping journey.',
    deliverables:['Store structure and product-category plan','Product page and cart/checkout concept','Order notification and fulfilment flow outline','Mobile, checkout and security QA checklist'],
    reviewNotes:['Confirm product count, shipping rules, returns and payment provider.','Live payment or order integrations require separate client authorization.'],
  };
  return {
    service:'Business Discovery & Growth Roadmap',
    outcome:'Clarify the highest-value digital improvement before committing to a service or budget.',
    deliverables:['Short business discovery summary','Prioritized opportunity list','Recommended service options','Next-step scope and estimate checklist'],
    reviewNotes:['A short human discovery review is needed before a fixed quotation.','The client can revise goals and preferences before approving scope.'],
  };
}

export default function App() {
  const [auth,setAuth]=useState<AppState>('loading');
  const [member,setMember]=useState<Member|null>(null);
  const [agencyProfile,setAgencyProfile]=useState<AgencyProfile|null>(null);
  const [agencyProfileForm,setAgencyProfileForm]=useState({display_name:'Brandwala Digital Studio',legal_name:'',business_email:'brandwaladigitalstudio@gmail.com',business_phone:'',website_url:''});
  const [agencyIdentityEvidenceRef,setAgencyIdentityEvidenceRef]=useState('');
  const [agencyIdentityLegalNameConfirmed,setAgencyIdentityLegalNameConfirmed]=useState(false);
  const [agencyIdentityAuthorityConfirmed,setAgencyIdentityAuthorityConfirmed]=useState(false);
  const [section,setSection]=useState('Overview');
  const [projectFilter,setProjectFilter]=useState<'all'|'done'|'partial'|'remaining'>('all');
  const [businesses,setBusinesses]=useState<Business[]>([]);
  const [proposals,setProposals]=useState<Proposal[]>([]);
  const [proposalRequests,setProposalRequests]=useState<ProposalRequest[]>([]);
  const [proposalPackages,setProposalPackages]=useState<ProposalPackage[]>([]);
  const [proposalForm,setProposalForm]=useState(newProposalForm);
  const [proposalApprovalNotes,setProposalApprovalNotes]=useState<Record<string,string>>({});
  const [proposalTaxTreatmentNotes,setProposalTaxTreatmentNotes]=useState<Record<string,string>>({});
  const [proposalTaxEvidenceRefs,setProposalTaxEvidenceRefs]=useState<Record<string,string>>({});
  const [proposalTaxEvidenceReviewed,setProposalTaxEvidenceReviewed]=useState<Record<string,boolean>>({});

  const [services,setServices]=useState<Service[]>([]);
  const [packageMap,setPackageMap]=useState<Record<string,ServicePackage[]>>({});
  const [selectedService,setSelectedService]=useState<Service|null>(null);
  const [packageForm,setPackageForm]=useState({name:'',description:'',price:'',currency:'PKR',scope:'',deliveryMin:'',deliveryMax:''});
  const [team,setTeam]=useState<TeamMember[]>([]);
  const [registrySources,setRegistrySources]=useState<RegistrySource[]>([]);
  const [scoutCandidates,setScoutCandidates]=useState<ScoutCandidate[]>([]);
  const [scoutRuns,setScoutRuns]=useState<ScoutRun[]>([]);
  const [scoutReviewForms,setScoutReviewForms]=useState<Record<string,{review_note:string;verification_url:string}>>({});
  const [privacyBusinessId,setPrivacyBusinessId]=useState('');
  const [privacyPreview,setPrivacyPreview]=useState<BusinessDeletionPreview|null>(null);
  const [agents,setAgents]=useState<Agent[]>([]);
  const [agentTasks,setAgentTasks]=useState<AgentTask[]>([]);
  const [schedulerStatus,setSchedulerStatus]=useState<SchedulerStatus>({globally_paused:true,enabled_agents:0,queued:0,running:0,succeeded:0,failed:0,mode:'dry_run_only',cron_interval_minutes:15});
  const [previewBeaconRunReport,setPreviewBeaconRunReport]=useState<PreviewBeaconRunReport|null>(null);
  const [beaconReport,setBeaconReport]=useState<BeaconReport|null>(null);
  const [orbitReport,setOrbitReport]=useState<OrbitReport|null>(null);
  const [orbitHandoffs,setOrbitHandoffs]=useState<OrbitHandoffApproval[]>([]);
  const [handoffSourceTaskId,setHandoffSourceTaskId]=useState('');
  const [handoffTargetAgentId,setHandoffTargetAgentId]=useState('');
  const [pulseReport,setPulseReport]=useState<PulseReport|null>(null);
  const [relayMessages,setRelayMessages]=useState<RelayMessage[]>([]);
  const [relayContacts,setRelayContacts]=useState<Contact[]>([]);
  const [echoDraft,setEchoDraft]=useState<{message_id:string;draft:{subject:string|null;body:string;notes:string[]}}|null>(null);
  const [relayForm,setRelayForm]=useState({business_id:'',contact_id:'',channel:'whatsapp',language:'en',body:''});
  const [agentWakeTimes,setAgentWakeTimes]=useState<Record<string,string>>({});
  const [overview,setOverview]=useState<Overview>({total_businesses:0,qualified_businesses:0,open_opportunities:0,verified_revenue:{PKR_minor:0,PKR_deals:0,USD_minor:0,USD_deals:0},pending_payment_deals:0,active_services:0});
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [showBusiness,setShowBusiness]=useState(false);
  const [showImport,setShowImport]=useState(false);
  const [importFileName,setImportFileName]=useState('');
  const [importSourceDescription,setImportSourceDescription]=useState('Owner-provided business list');
  const [importPreview,setImportPreview]=useState<ReturnType<typeof parseBusinessCsv>|null>(null);
  const [importError,setImportError]=useState('');
  const [importBatches,setImportBatches]=useState<ImportBatch[]>([]);
  const [showMember,setShowMember]=useState(false);
  const [showService,setShowService]=useState(false);
  const [businessDetail,setBusinessDetail]=useState<BusinessDetail|null>(null);
  const [discoveryForm,setDiscoveryForm]=useState(newDiscoveryForm);
  const [fieldVisitForm,setFieldVisitForm]=useState(newFieldVisitForm);
  const [contactForm,setContactForm]=useState({display_name:'',role_title:'',business_email:'',business_phone:'',public_source_url:''});
  const [sourceForm,setSourceForm]=useState({source_url:'',source_name:'Official business page',collection_method:'manual',evidence_summary:''});
  const [sourceReviewNotes,setSourceReviewNotes]=useState<Record<string,string>>({});
  const [sourceEvidenceDrafts,setSourceEvidenceDrafts]=useState<Record<string,string>>({});
  const [lensReviewBriefs,setLensReviewBriefs]=useState<Record<string,LensReviewBrief>>({});
  const [scoreForm,setScoreForm]=useState({needFit:50,businessPotential:50,digitalGap:50,contactability:50,marketFit:50});
  const [scoreEvidence,setScoreEvidence]=useState({needFit:'',businessPotential:'',digitalGap:'',contactability:'',marketFit:''});
  const [permissionForm,setPermissionForm]=useState({contact_id:'',channel:'email',purpose:'customer_requested_service_response',evidence_ref:'',owner_confirmed_explicit_permission:false});
  const [suppressionRecords,setSuppressionRecords]=useState<ContactSuppression[]>([]);
  const [suppressionForm,setSuppressionForm]=useState({contact_id:'',channel:'email',reason:'customer_opt_out',evidence_ref:''});
  const [suppressionRemovalId,setSuppressionRemovalId]=useState('');
  const [suppressionRemovalForm,setSuppressionRemovalForm]=useState({reason:'customer_reconsented',evidence_ref:''});
  const [registryForm,setRegistryForm]=useState({name:'',base_url:'',source_type:'directory',terms_url:'',access_method:'manual_research',rate_limit_per_minute:'1',daily_limit:'20'});
  const isScoutOverpassRegistryForm=isScoutOverpassRegistryUrl(registryForm.base_url);
  const [registryReviewNotes,setRegistryReviewNotes]=useState<Record<string,string>>({});
  const [registryQuotaDrafts,setRegistryQuotaDrafts]=useState<Record<string,{rate_limit_per_minute:string;daily_limit:string}>>({});
  const [acceptedDealForm,setAcceptedDealForm]=useState({customer_acceptance_ref:'',proposal_id:'',owner_confirmed_written_acceptance:false});
  const [paymentEvidence,setPaymentEvidence]=useState<Record<string,{payment_evidence_ref:string;paid_at:string;owner_confirmed_payment_cleared:boolean}>>({});
  const [search,setSearch]=useState('');
  const [businessForm,setBusinessForm]=useState({name:'',website_url:'',industry:'Restaurant',city:'Karachi'});
  const [journeyStep,setJourneyStep]=useState(0);
  const [journeyCopied,setJourneyCopied]=useState(false);
  const [journeyForm,setJourneyForm]=useState({
    goal:'I need a professional website',
    business_name:'',
    website_url:'',
    location:'',
    audience:'',
    budget:'Not sure yet',
    timeline:'Flexible',
    contact_name:'',
    email:'',
    phone:'',
    consent:false,
  });
  const journeyPlan=buildJourneyPlan(journeyForm.goal);
  const journeyBrief=[
    'BRANDWALA · CLIENT DISCOVERY BRIEF',
    'Status: Internal preview only — not submitted or stored',
    'Business: '+journeyForm.business_name,
    'Goal: '+journeyForm.goal,
    'Website: '+(journeyForm.website_url||'Not provided'),
    'Location: '+(journeyForm.location||'Not provided'),
    'Target customers: '+(journeyForm.audience||'Not provided'),
    'Budget: '+journeyForm.budget,
    'Timeline: '+journeyForm.timeline,
    'Contact: '+journeyForm.contact_name,
    'Email: '+(journeyForm.email||'Not provided'),
    'Phone: '+(journeyForm.phone||'Not provided'),
    'Consent to save enquiry: '+(journeyForm.consent?'Yes':'No'),
    'Suggested service: '+journeyPlan.service,
    'Suggested outcome: '+journeyPlan.outcome,
    'Suggested deliverables: '+journeyPlan.deliverables.join('; '),
    'Human review: '+journeyPlan.reviewNotes.join(' '),
    'Next step: Human review before any quote, contact or work begins.',
  ].join('\\n');
  const [memberForm,setMemberForm]=useState({email:'',display_name:'',role:'operator'});
  const [serviceForm,setServiceForm]=useState({name:'',category:'development',description:'',currency:'PKR',price_min:'',price_max:''});

  async function refreshWorkspace() {
    setLoading(true); setError('');
    const privileged = member?.role==='owner'||member?.role==='admin';
    const canReadFollowUps = member?.role==='owner'||member?.role==='admin'||member?.role==='operator';
    const canReadConversations = privileged;
    try {
      const [leadData,serviceData,sourceData,scoutCandidateData,scoutRunData,overviewData,agentData,taskData,schedulerData,proposalData,proposalReadiness,beaconData,orbitData,handoffData,pulseData,relayData,suppressionData] = await Promise.all([
        api<{businesses:Business[]}>('/crm/businesses'),
        api<{services:Service[]}>('/services'),
        privileged ? api<{sources:RegistrySource[]}>('/compliance/sources') : Promise.resolve({sources:[] as RegistrySource[]}),
        privileged ? api<{candidates:ScoutCandidate[]}>('/agents/scout/candidates?limit=100') : Promise.resolve({candidates:[] as ScoutCandidate[]}),
        privileged ? api<{runs:ScoutRun[]}>('/agents/scout/runs') : Promise.resolve({runs:[] as ScoutRun[]}),
        privileged ? api<Overview>('/analytics/overview') : Promise.resolve(overview),
        privileged ? api<{agents:Agent[]}>('/agents') : Promise.resolve({agents}),
        privileged ? api<{tasks:AgentTask[]}>('/tasks?limit=40') : Promise.resolve({tasks:agentTasks}),
        privileged ? api<SchedulerStatus>('/scheduler/status') : Promise.resolve(schedulerStatus),
        privileged ? api<{proposals:Proposal[]}>('/proposals') : Promise.resolve({proposals:[] as Proposal[]}),
        privileged ? api<{proposal_requests:ProposalRequest[];active_packages:ProposalPackage[]}>('/proposals/readiness') : Promise.resolve({proposal_requests:[] as ProposalRequest[],active_packages:[] as ProposalPackage[]}),
        privileged ? api<BeaconReport>('/agents/beacon/report') : Promise.resolve(beaconReport),
        privileged ? api<OrbitReport>('/agents/orbit/report') : Promise.resolve(orbitReport),
        privileged ? api<{approvals:OrbitHandoffApproval[]}>('/approvals?type=orbit_handoff') : Promise.resolve({approvals:orbitHandoffs}),
        canReadFollowUps ? api<{report:PulseReport}>('/agents/pulse/reminders') : Promise.resolve({report:null as PulseReport|null}),
        canReadConversations ? api<{messages:RelayMessage[]}>('/crm/conversations?limit=50') : Promise.resolve({messages:[] as RelayMessage[]}),
        privileged ? api<{suppressions:ContactSuppression[]}>('/crm/suppressions') : Promise.resolve({suppressions:[] as ContactSuppression[]}),
      ]);
      setBusinesses(leadData.businesses);
      setProposals(proposalData.proposals);
      setProposalRequests(proposalReadiness.proposal_requests);
      setProposalPackages(proposalReadiness.active_packages);
      setServices(serviceData.services);
      setRegistrySources(sourceData.sources);
      setScoutCandidates(scoutCandidateData.candidates);
      setScoutRuns(scoutRunData.runs);
      setOverview(overviewData);
      setAgents(agentData.agents);
      setAgentTasks(taskData.tasks);
      setSchedulerStatus(schedulerData);
      setBeaconReport(beaconData);
      setOrbitReport(orbitData);
      setOrbitHandoffs(handoffData.approvals);
      setPulseReport(pulseData.report);
      setRelayMessages(relayData.messages);
      setSuppressionRecords(suppressionData.suppressions);
      setAgentWakeTimes((current)=>Object.fromEntries(agentData.agents.map(agent=>[agent.id,current[agent.id]||safeWakeTime(agent.schedule_json)])));
      const packageResults=await Promise.all(serviceData.services.map(async service=>{
        const result=await api<{packages:ServicePackage[]}>('/services/'+service.id+'/packages');
        return [service.id,result.packages] as const;
      }));
      setPackageMap(Object.fromEntries(packageResults));
      if(privileged) {
        const [teamData,importData]=await Promise.all([
          api<{members:TeamMember[]}>('/team/members'),
          api<{imports:ImportBatch[]}>('/crm/imports'),
        ]);
        setTeam(teamData.members);
        setImportBatches(importData.imports);
      }
      if(member?.role==='owner') {
        const profileData=await api<{profile:AgencyProfile|null}>('/agency/profile');
        setAgencyProfile(profileData.profile);
        if(profileData.profile) setAgencyProfileForm({
          display_name:profileData.profile.display_name||'Brandwala Digital Studio',
          legal_name:profileData.profile.legal_name||'',
          business_email:profileData.profile.business_email||'',
          business_phone:profileData.profile.business_phone||'',
          website_url:profileData.profile.website_url||'',
        });
      }
    } catch(e) { setError(e instanceof Error?e.message:'Could not load workspace data.'); }
    finally { setLoading(false); }
  }

  async function loadRelayContacts(businessId:string) {
    if(!businessId) { setRelayContacts([]); return; }
    try { const result=await api<{contacts:Contact[]}>('/crm/businesses/'+businessId); setRelayContacts(result.contacts); }
    catch { setRelayContacts([]); }
  }

  async function createEchoDraft(messageId:string) {
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{message_id:string;draft:{subject:string|null;body:string;notes:string[]}}>('/crm/messages/'+messageId+'/echo-draft');
      setEchoDraft({message_id:messageId,draft:result.draft});
    } catch(e) { setEchoDraft(null); setError(e instanceof Error?e.message:'ECHO could not prepare this draft. Check the active channel permission and linked contact.'); }
    finally { setLoading(false); }
  }

  async function recordInboundMessage(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!relayForm.business_id) { setError('Select the business linked to this inbound message.'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{handover:{handover_status:string}}>('/crm/businesses/'+relayForm.business_id+'/conversations/inbound',{
        method:'POST',body:JSON.stringify({channel:relayForm.channel,language:relayForm.language,body:relayForm.body,contact_id:relayForm.contact_id||null}),
      });
      setRelayForm({...relayForm,body:'',contact_id:''});
      setSuccess('Inbound message recorded verbatim. Human review is required; no reply or notification was sent.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not record inbound message.'); }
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

  // Read-only scheduler status refresh. Poll only while the AI Agents screen is open.
  useEffect(()=>{
    if(auth!=='ready'||section!=='AI Agents') return;
    let stopped=false;
    let syncing=false;
    const sync=async()=>{
      if(syncing) return;
      syncing=true;
      try {
        const [agentData,taskData,schedulerData]=await Promise.all([
          api<{agents:Agent[]}>('/agents'),
          api<{tasks:AgentTask[]}>('/tasks?limit=40'),
          api<SchedulerStatus>('/scheduler/status'),
        ]);
        if(stopped) return;
        setAgents(agentData.agents);
        setAgentTasks(taskData.tasks);
        setSchedulerStatus(schedulerData);
        } catch {
        // Preserve the last verified snapshot if a read-only refresh fails.
      } finally {
        syncing=false;
      }
    };
    void sync();
    const interval=window.setInterval(()=>void sync(),5000);
    return ()=>{ stopped=true; window.clearInterval(interval); };
  },[auth,section]);

  async function bootstrap() {
    setLoading(true); setError('');
    try {
      const result=await api<{member:Member}>('/auth/bootstrap',{method:'POST',body:JSON.stringify({display_name:'Workspace Owner'})});
      setMember(result.member); setAuth('ready');
    } catch(e) { setError(e instanceof Error?e.message:'Owner setup failed.'); }
    finally { setLoading(false); }
  }


  async function chooseImportFile(file:File|null) {
    setImportError('');
    setImportPreview(null);
    setImportFileName('');
    if(!file) return;
    if(!file.name.toLowerCase().endsWith('.csv')) { setImportError('Please choose a .csv file.'); return; }
    if(file.size>65_536) { setImportError('CSV file must be 64 KB or smaller.'); return; }
    try {
      const parsed=parseBusinessCsv(await file.text());
      setImportFileName(file.name.slice(0,120));
      setImportPreview(parsed);
    } catch(e) {
      setImportError(e instanceof Error?e.message:'Could not read this CSV file.');
    }
  }

  async function submitCsvImport(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!importPreview || !importFileName) return;
    setLoading(true); setError(''); setSuccess(''); setImportError('');
    try {
      const result=await api<{created_count:number;duplicate_count:number;invalid_count:number}>('/crm/import/manual',{
        method:'POST',
        body:JSON.stringify({
          file_name:importFileName,
          source_description:importSourceDescription,
          rows:importPreview.rows,
        }),
      });
      setSuccess(`CSV import complete: ${result.created_count} added, ${result.duplicate_count} duplicates skipped, ${result.invalid_count} invalid rows skipped. No messages were sent.`);
      setShowImport(false);
      setImportPreview(null); setImportFileName('');
      await refreshWorkspace();
    } catch(e) {
      setImportError(e instanceof Error?e.message:'CSV import failed.');
    } finally { setLoading(false); }
  }

  async function saveBusiness(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name=businessForm.name.trim();
    const industry=businessForm.industry.trim();
    const city=businessForm.city.trim()||null;
    const websiteUrl=businessForm.website_url.trim()||null;
    if(name.length<2||name.length>120) { setError('Business name must be 2–120 characters.'); return; }
    if(industry.length<2||industry.length>80) { setError('Industry must be 2–80 characters.'); return; }
    if(city!==null&&(city.length<2||city.length>100)) { setError('City must be 2–100 characters or left blank.'); return; }
    if(websiteUrl!==null&&websiteUrl.length>500) { setError('Website address must be 500 characters or fewer.'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses',{method:'POST',body:JSON.stringify({
        name,website_url:websiteUrl,industry,city,
      })});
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
    event.preventDefault();
    const priceMin=serviceForm.price_min===''?null:Number(serviceForm.price_min);
    const priceMax=serviceForm.price_max===''?null:Number(serviceForm.price_max);
    if([priceMin,priceMax].some(value=>value!==null&&(!Number.isSafeInteger(value)||value<0))) {
      setError('Service prices must be non-negative whole numbers within the safe integer limit.'); return;
    }
    if(priceMin!==null&&priceMax!==null&&priceMax<priceMin) {
      setError('Maximum price cannot be lower than minimum price.'); return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/services',{method:'POST',body:JSON.stringify({
        name:serviceForm.name,category:serviceForm.category,description:serviceForm.description,
        currency:serviceForm.currency,price_min:priceMin,price_max:priceMax,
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


  async function previewBusinessDeletion(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(member?.role!=='owner'||!privacyBusinessId) return;
    setLoading(true); setError(''); setSuccess(''); setPrivacyPreview(null);
    try {
      const result=await api<BusinessDeletionPreview>('/compliance/privacy/deletion-preview',{
        method:'POST',
        body:JSON.stringify({business_id:privacyBusinessId}),
      });
      setPrivacyPreview(result);
    } catch(e) { setPrivacyPreview(null); setError(e instanceof Error?e.message:'Could not preview linked customer records.'); }
    finally { setLoading(false); }
  }

  async function updateAgent(agent:Agent,enabled:boolean) {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/agents/'+agent.id,{method:'PATCH',body:JSON.stringify({
        enabled,
        wake_time:agentWakeTimes[agent.id]||safeWakeTime(agent.schedule_json),
        timezone:agent.timezone||'Asia/Karachi',
      })});
      setSuccess(enabled?'Agent enabled in dry-run mode. No external action is permitted.':'Agent paused.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update agent.'); }
    finally { setLoading(false); }
  }

  async function runAgentNow(agent:Agent) {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/agents/'+agent.id+'/run-now',{method:'POST',body:JSON.stringify({})});
      setSuccess('Dry-run task queued. It will be processed by the 15-minute scheduler.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not queue dry-run task.'); }
    finally { setLoading(false); }
  }

  async function toggleGlobalScheduler() {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      const action=schedulerStatus.globally_paused?'resume':'stop-all';
      await api('/scheduler/'+action,{method:'POST',body:JSON.stringify({})});
      setSuccess(schedulerStatus.globally_paused?'Scheduler resumed. All agents remain individually paused until you enable them.':'STOP ALL completed. All agents and queued/running tasks were paused or cancelled.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update scheduler state.'); }
    finally { setLoading(false); }
  }

  async function runPreviewBeaconOnce() {
    if(member?.role!=='owner' || loading) return;
    const confirmed=window.confirm(
      'Run one isolated Preview BEACON dry-run? Only BEACON will be enabled temporarily. The app will run one read-only snapshot and then execute STOP ALL. Outbound stays paused. No AI calls or customer messages.'
    );
    if(!confirmed) return;

    setLoading(true); setError(''); setSuccess(''); setPreviewBeaconRunReport(null);
    let cleanupRequired=false;
    let operationError:string|null=null;
    let stopError:string|null=null;
    let taskVerified=false;
    let safetyRestored=false;
    let completed:{task_id:string;status:string;attempts:number;completed_at:string|null;ai_calls:number;outbound_messages:number}|null=null;

    try {
      const [identity,health,agentResponse,status]=await Promise.all([
        api<{member:Member}>('/auth/me'),
        api<{environment:string;database:string;outbound:string}>('/health'),
        api<{agents:Agent[]}>('/agents'),
        api<SchedulerStatus>('/scheduler/status'),
      ]);
      if(identity.member?.role!=='owner' || identity.member.status!=='active') throw new Error('OWNER_VERIFICATION_FAILED');
      if(health.environment!=='preview' || health.database!=='ready' || health.outbound!=='paused') throw new Error('PREVIEW_HEALTH_OR_OUTBOUND_GUARD_FAILED');

      const currentAgents=agentResponse.agents||[];
      const beacon=currentAgents.find(agent=>agent.name==='BEACON' && agent.role==='analytics');
      if(!beacon || beacon.enabled!==0 || beacon.status!=='paused') throw new Error('BEACON_NOT_IN_EXPECTED_PAUSED_STATE');
      if(currentAgents.some(agent=>agent.name!=='BEACON' && agent.enabled!==0)) throw new Error('OTHER_AGENT_ALREADY_ENABLED');
      if(status.globally_paused!==true || status.enabled_agents!==0 || status.queued!==0 || status.running!==0) throw new Error('SCHEDULER_NOT_IN_CLEAN_PAUSED_STATE');

      // Set this before the first write so STOP ALL still runs if a response is interrupted.
      cleanupRequired=true;
      await api<{success:boolean}>('/agents/'+encodeURIComponent(beacon.id),{
        method:'PATCH',
        body:JSON.stringify({
          enabled:true,
          wake_time:safeWakeTime(beacon.schedule_json),
          timezone:beacon.timezone||'Asia/Karachi',
        }),
      });
      const resumed=await api<{success:boolean;globally_paused:boolean}>('/scheduler/resume',{
        method:'POST',
        body:JSON.stringify({}),
      });
      if(resumed.success!==true || resumed.globally_paused!==false) throw new Error('SCHEDULER_RESUME_NOT_CONFIRMED');

      const run=await api<{
        success:boolean;task_id:string;status:string;attempts:number;completed_at:string|null;
        error_code:string|null;outbound_messages:number;ai_calls:number;
      }>('/scheduler/preview/beacon/run-once',{
        method:'POST',
        body:JSON.stringify({}),
      });
      if(run.success!==true || run.status!=='succeeded' || run.attempts!==1 ||
        !run.task_id || run.ai_calls!==0 || run.outbound_messages!==0) {
        throw new Error('BEACON_RUN_NOT_SUCCESSFUL: '+(run.error_code||run.status||'unknown'));
      }
      completed={
        task_id:run.task_id,
        status:run.status,
        attempts:run.attempts,
        completed_at:run.completed_at,
        ai_calls:run.ai_calls,
        outbound_messages:run.outbound_messages,
      };
    } catch(e) {
      operationError=e instanceof Error?e.message:'BEACON_PREVIEW_RUN_FAILED';
    } finally {
      if(cleanupRequired) {
        try {
          await api<{success:boolean;globally_paused:boolean}>('/scheduler/stop-all',{
            method:'POST',
            body:JSON.stringify({}),
          });
        } catch(e) {
          stopError=e instanceof Error?e.message:'STOP_ALL_REQUEST_FAILED';
        }
      }

      if(cleanupRequired) {
        try {
          const [agentsAfter,statusAfter,healthAfter,tasksAfter]=await Promise.all([
            api<{agents:Agent[]}>('/agents'),
            api<SchedulerStatus>('/scheduler/status'),
            api<{environment:string;database:string;outbound:string}>('/health'),
            api<{tasks:AgentTask[]}>('/tasks?limit=100'),
          ]);
          const task=completed?(tasksAfter.tasks||[]).find(item=>item.id===completed!.task_id):undefined;
          taskVerified=!!completed && !!task && task.agent_name==='BEACON' &&
            task.task_type==='beacon_snapshot' && task.status==='succeeded';
          safetyRestored=statusAfter.globally_paused===true && statusAfter.enabled_agents===0 &&
            statusAfter.queued===0 && statusAfter.running===0 &&
            (agentsAfter.agents||[]).every(agent=>agent.enabled===0 && agent.status==='paused') &&
            healthAfter.environment==='preview' && healthAfter.database==='ready' &&
            healthAfter.outbound==='paused';
        } catch(e) {
          stopError=stopError|| (e instanceof Error?e.message:'FINAL_SAFETY_VERIFICATION_FAILED');
        }
      }

      if(completed) {
        setPreviewBeaconRunReport({...completed,task_verified:taskVerified,safety_restored:safetyRestored});
      }
      try { await refreshWorkspace(); } catch { /* retain the explicit task and safety result below */ }
      setLoading(false);
    }

    if(operationError) {
      setError('BEACON Preview test did not complete: '+operationError+
        (cleanupRequired && !safetyRestored? ' STOP ALL safety restoration is NOT confirmed; use the STOP ALL control immediately.':''));
    } else if(cleanupRequired && (!safetyRestored || !taskVerified)) {
      setError('BEACON result or final safety state could not be fully verified. Check task activity and confirm STOP ALL before proceeding.'+
        (stopError?' '+stopError:''));
    } else if(stopError) {
      setError('BEACON may have completed, but cleanup verification needs attention: '+stopError);
    } else if(completed) {
      setSuccess('BEACON Preview dry-run succeeded (one task; 0 AI calls; 0 outbound messages). STOP ALL confirmed: all agents and scheduler are paused; outbound remains paused.');
    }
  }

  async function cancelAgentTask(task:AgentTask) {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/tasks/'+task.id+'/cancel',{method:'POST',body:JSON.stringify({})});
      setSuccess('Queued task cancelled.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not cancel task.'); }
    finally { setLoading(false); }
  }

  async function proposeOrbitHandoff() {
    if(member?.role!=='owner') return;
    if(!handoffSourceTaskId || !handoffTargetAgentId) {
      setError('Select a succeeded parent task and a target internal role.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{approval:{id:string;status:string;task_type:string}}>('/tasks/'+handoffSourceTaskId+'/handoff-proposals',{
        method:'POST',body:JSON.stringify({target_agent_id:handoffTargetAgentId}),
      });
      setSuccess(result.approval.status==='pending'?'Owner approval proposal saved. No child task has been queued yet.':'This handoff already has a pending or approved request.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not create the handoff proposal.'); }
    finally { setLoading(false); }
  }

  async function decideOrbitHandoff(approval:OrbitHandoffApproval,decision:'approve'|'reject') {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/approvals/'+approval.id+'/decision',{
        method:'POST',body:JSON.stringify({decision,reason:decision==='approve'?'Owner approved internal handoff.':'Owner rejected internal handoff.'}),
      });
      setSuccess(decision==='approve'?'Handoff approved and one dependent internal task queued. The global scheduler pause still controls execution.':'Handoff rejected. No task was queued.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not record the handoff decision.'); }
    finally { setLoading(false); }
  }

  async function updateMember(id:string,status:string) {
    setError('');
    try { await api('/team/members/'+id,{method:'PATCH',body:JSON.stringify({status})}); await refreshWorkspace(); }
    catch(e) { setError(e instanceof Error?e.message:'Could not update member.'); }
  }


  async function openBusiness(id:string) {
    // Owner attestations are scoped to the open profile/deal and must never carry across a profile switch or reopen.
    setAcceptedDealForm({customer_acceptance_ref:'',proposal_id:'',owner_confirmed_written_acceptance:false});
    setPaymentEvidence({});
    setError(''); setSuccess(''); setLoading(true);
    try {
      const detail=await api<BusinessDetail>('/crm/businesses/'+id);
      let closerSummary:CloserSummary|null=null;
      if(detail.discoveries.length>0) {
        try {
          const result=await api<{summary:CloserSummary}>('/crm/businesses/'+id+'/closer-summary');
          closerSummary=result.summary;
        } catch(e) {
          setError(e instanceof Error?'CLOSER summary unavailable: '+e.message:'CLOSER summary unavailable.');
        }
      }
      setBusinessDetail({...detail,closer_summary:closerSummary});
      setSuppressionForm({contact_id:'',channel:'email',reason:'customer_opt_out',evidence_ref:''});
      setDiscoveryForm(newDiscoveryForm());
      setFieldVisitForm(newFieldVisitForm());
      setContactForm({display_name:'',role_title:'',business_email:'',business_phone:'',public_source_url:''});
      setSourceForm({source_url:'',source_name:'Official business page',collection_method:'manual',evidence_summary:''});
      setScoreForm({needFit:50,businessPotential:50,digitalGap:50,contactability:50,marketFit:50});
      setPermissionForm({contact_id:'',channel:'email',purpose:'Requested business quotation',evidence_ref:'',owner_confirmed_explicit_permission:false});
    } catch(e) { setError(e instanceof Error?e.message:'Could not load business detail.'); }
    finally { setLoading(false); }
  }

  async function saveContact(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessDetail.business.id+'/contacts',{method:'POST',body:JSON.stringify(contactForm)});
      setSuccess('Contact saved. Marketing permission remains unknown until separate evidence is recorded.');
      await openBusiness(businessDetail.business.id);
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not add contact.'); }
    finally { setLoading(false); }
  }

  async function saveSource(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessDetail.business.id+'/sources',{method:'POST',body:JSON.stringify(sourceForm)});
      setSuccess('Research source saved as unverified. Review its terms and findings before use.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not save source.'); }
    finally { setLoading(false); }
  }

  async function inspectBusinessSource(sourceId:string) {
    if(!businessDetail || member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{inspection:{inspection:LensWebsiteInspection}}>('/crm/businesses/'+businessDetail.business.id+'/sources/'+sourceId+'/inspect',{method:'POST',body:JSON.stringify({})});
      setSourceEvidenceDrafts({...sourceEvidenceDrafts,[sourceId]:lensEvidenceSummary(result.inspection.inspection)});
      setSuccess('LENS inspected one page. Review the captured facts before marking the source verified; nothing was sent or crawled.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not inspect the public page.'); }
    finally { setLoading(false); }
  }

  async function generateLensReviewBrief(sourceId:string) {
    if(!businessDetail || member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{brief:LensReviewBrief}>('/crm/businesses/'+businessDetail.business.id+'/sources/'+sourceId+'/review-brief',{
        method:'POST',body:JSON.stringify({}),
      });
      setLensReviewBriefs({...lensReviewBriefs,[sourceId]:result.brief});
      setSuccess('Internal LENS review brief saved. Check the questions with the business before discussing services; nothing was sent.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not create the internal LENS review brief.'); }
    finally { setLoading(false); }
  }

  async function reviewSource(sourceId:string,status:'verified'|'rejected') {
    if(!businessDetail || member?.role!=='owner') return;
    const reviewNote=sourceReviewNotes[sourceId]||'';
    if(reviewNote.trim().length<12) { setError('Source review note must explain what you checked (at least 12 characters).'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      const source=businessDetail.sources.find(item=>item.id===sourceId);
      await api('/crm/businesses/'+businessDetail.business.id+'/sources/'+sourceId+'/review',{method:'PATCH',body:JSON.stringify({status,review_note:reviewNote,evidence_summary:sourceEvidenceDrafts[sourceId]??source?.evidence_summary??''})});
      setSourceReviewNotes({...sourceReviewNotes,[sourceId]:''});
      setSuccess(status==='verified'?'Source marked owner-reviewed. Only the documented finding may support a factual claim.':'Source rejected and excluded from verified evidence.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not review source.'); }
    finally { setLoading(false); }
  }

  async function saveScore(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessDetail.business.id+'/score',{method:'POST',body:JSON.stringify({...scoreForm,evidence:scoreEvidence})});
      setSuccess('Lead score recorded with its factors and explanation.');
      await openBusiness(businessDetail.business.id);
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not score business.'); }
    finally { setLoading(false); }
  }

  async function saveFieldVisit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail || !['owner','admin','operator'].includes(member?.role||'')) return;
    const businessId=businessDetail.business.id;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessId+'/field-visits',{
        method:'POST',body:JSON.stringify(fieldVisitForm),
      });
      setFieldVisitForm(newFieldVisitForm());
      await openBusiness(businessId);
      setSuccess('Field visit outcome saved. Discovery and channel-specific permission remain separate records; nothing was sent.');
    } catch(e) { setError(e instanceof Error?e.message:'Could not save the field visit outcome.'); }
    finally { setLoading(false); }
  }

  async function saveDiscovery(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail || !['owner','admin','operator'].includes(member?.role||'')) return;
    const validated=validateDiscoveryInput(discoveryForm);
    if(!validated) {
      setError(discoveryForm.proposal_requested&&discoveryForm.decision_maker_status!=='confirmed'
        ? 'Confirm that the representative is the decision-maker before recording an explicit proposal request.'
        : 'Check the interaction date, confirmed need, next step and field length limits before saving.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessDetail.business.id+'/discoveries',{
        method:'POST',body:JSON.stringify(validated),
      });
      setSuccess('Customer discovery saved. No proposal was created and no message was sent.');
      setDiscoveryForm(newDiscoveryForm());
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not save customer discovery.'); }
    finally { setLoading(false); }
  }

  async function reviewPulseReminder(discoveryRecordId:string) {
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/agents/pulse/reminders/'+encodeURIComponent(discoveryRecordId)+'/review',{
        method:'POST',body:JSON.stringify({}),
      });
      setSuccess('PULSE reminder marked reviewed internally. This does not record customer contact or change permission.');
      await refreshWorkspace();
    } catch(e) {
      setError(e instanceof Error?e.message:'Could not review this PULSE reminder. Refresh the list and try again.');
    } finally { setLoading(false); }
  }

  function selectProposalPackage(packageId:string) {
    const selected=proposalPackages.find(item=>item.service_package_id===packageId);
    if(!selected) {
      setProposalForm({...proposalForm,service_package_id:packageId});
      return;
    }
    const defaults=proposalSnapshot(selected.scope_json);
    const request=proposalRequests.find(item=>item.discovery_record_id===proposalForm.discovery_record_id);
    setProposalForm({
      ...proposalForm,
      service_package_id:packageId,
      proposal_title:proposalForm.proposal_title || (request?request.business_name+' — '+selected.name:selected.name),
      scope_items:(defaults.scope||[]).join('\n'),
      exclusions:(defaults.exclusions||[]).join('\n'),
      assumptions:(defaults.assumptions||[]).join('\n'),
    });
  }

  async function saveProposal(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(member?.role!=='owner') return;
    const candidate={
      discovery_record_id:proposalForm.discovery_record_id,
      service_package_id:proposalForm.service_package_id,
      proposal_title:proposalForm.proposal_title,
      valid_until:proposalForm.valid_until,
      payment_terms:proposalForm.payment_terms,
      tax_treatment_note:proposalForm.tax_treatment_note,
      scope_items:proposalForm.scope_items.split('\\n').map(item=>item.trim()).filter(Boolean),
      exclusions:proposalForm.exclusions.split('\\n').map(item=>item.trim()).filter(Boolean),
      assumptions:proposalForm.assumptions.split('\\n').map(item=>item.trim()).filter(Boolean),
    };
    const validated=validateProposalInput(candidate);
    if(!validated) {
      setError('Check the proposal title, request, active package, expiry date, payment terms, and list limits (20 scope, 30 exclusions, 20 assumptions; 2–240 characters per item).');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/proposals',{method:'POST',body:JSON.stringify(validated)});
      setProposalForm(newProposalForm());
      setSuccess('Internal proposal draft saved. It has not been approved or sent to the customer.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not save proposal draft.'); }
    finally { setLoading(false); }
  }

  async function approveProposal(proposalId:string,currentTaxNote:string,currentEvidenceRef:string) {
    if(member?.role!=='owner') return;
    const approvalNote=proposalApprovalNotes[proposalId]||'';
    const taxTreatmentNote=proposalTaxTreatmentNotes[proposalId]??currentTaxNote;
    const taxEvidenceRef=proposalTaxEvidenceRefs[proposalId]??currentEvidenceRef;
    if(!proposalTaxEvidenceReviewed[proposalId]) { setError('Open and review the tax evidence source, then confirm the review checkbox.'); return; }
    if(approvalNote.trim().length<10) { setError('Write a meaningful owner approval note (at least 10 characters).'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/proposals/'+proposalId+'/approve',{method:'POST',body:JSON.stringify({
        approval_note:approvalNote,
        tax_treatment_note:taxTreatmentNote,
        tax_evidence_ref:taxEvidenceRef,
        tax_evidence_reviewed:true,
      })});
      setProposalApprovalNotes({...proposalApprovalNotes,[proposalId]:''});
      setProposalTaxTreatmentNotes({...proposalTaxTreatmentNotes,[proposalId]:''});
      setProposalTaxEvidenceRefs({...proposalTaxEvidenceRefs,[proposalId]:''});
      setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[proposalId]:false});
      setSuccess('Proposal approved internally. Tax evidence review recorded; no message or customer notification was sent.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not approve proposal.'); }
    finally { setLoading(false); }
  }

  async function recordPermission(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail || member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/contacts/'+permissionForm.contact_id+'/permissions',{method:'POST',body:JSON.stringify({
        channel:permissionForm.channel,purpose:permissionForm.purpose,evidence_ref:permissionForm.evidence_ref,
        owner_confirmed_explicit_permission:permissionForm.owner_confirmed_explicit_permission,
      })});
      setPermissionForm({...permissionForm,evidence_ref:'',owner_confirmed_explicit_permission:false});
      setSuccess('Permission evidence recorded. This does not send a message.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not record permission evidence.'); }
    finally { setLoading(false); }
  }

  async function withdrawPermission(contactId:string,permissionId:string) {
    if(!businessDetail || (member?.role!=='owner' && member?.role!=='admin')) return;
    setLoading(true); setError('');
    try {
      await api('/crm/contacts/'+contactId+'/permissions/'+permissionId+'/withdraw',{method:'PATCH',body:JSON.stringify({})});
      setSuccess('Permission marked withdrawn.');
      await openBusiness(businessDetail.business.id);
    } catch(e) { setError(e instanceof Error?e.message:'Could not withdraw permission.'); }
    finally { setLoading(false); }
  }

  async function refreshSuppressions() {
    if(member?.role!=='owner' && member?.role!=='admin') { setSuppressionRecords([]); return; }
    const result=await api<{suppressions:ContactSuppression[]}>('/crm/suppressions');
    setSuppressionRecords(result.suppressions);
  }

  async function recordContactSuppression(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail || member?.role!=='owner' || !suppressionForm.contact_id) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/contacts/'+suppressionForm.contact_id+'/suppression',{
        method:'POST',
        body:JSON.stringify({
          channel:suppressionForm.channel,
          reason:suppressionForm.reason,
          evidence_ref:suppressionForm.evidence_ref,
        }),
      });
      setSuppressionForm({...suppressionForm,evidence_ref:''});
      setSuccess('Channel suppression recorded. ECHO will withhold matching drafts; no message was sent.');
      await refreshSuppressions();
    } catch(e) { setError(e instanceof Error?e.message:'Could not record the channel suppression.'); }
    finally { setLoading(false); }
  }

  async function removeContactSuppression(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(member?.role!=='owner' || !suppressionRemovalId) return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/suppressions/'+suppressionRemovalId,{
        method:'DELETE',
        body:JSON.stringify(suppressionRemovalForm),
      });
      setSuccess('Suppression removed with evidence and audit history. Check any permission status separately; no message was sent.');
      setSuppressionRemovalId('');
      setSuppressionRemovalForm({reason:'customer_reconsented',evidence_ref:''});
      await refreshSuppressions();
    } catch(e) { setError(e instanceof Error?e.message:'Could not remove the suppression.'); }
    finally { setLoading(false); }
  }



  async function createAcceptedDeal(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!businessDetail || member?.role!=='owner') return;
    if(!acceptedDealForm.owner_confirmed_written_acceptance) {
      setError('Confirm that the customer explicitly accepted the approved written scope and terms.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/businesses/'+businessDetail.business.id+'/deals',{method:'POST',body:JSON.stringify({
        customer_acceptance_ref:acceptedDealForm.customer_acceptance_ref,
        proposal_id:acceptedDealForm.proposal_id,
        owner_confirmed_written_acceptance:acceptedDealForm.owner_confirmed_written_acceptance,
      })});
      setAcceptedDealForm({customer_acceptance_ref:'',proposal_id:'',owner_confirmed_written_acceptance:false});
      setSuccess('Owner-attested written acceptance recorded from the approved proposal. It remains pending payment and is not revenue.');
      await openBusiness(businessDetail.business.id);
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not record accepted project.'); }
    finally { setLoading(false); }
  }

  async function verifyDealPayment(dealId:string) {
    if(!businessDetail || member?.role!=='owner') return;
    const evidence=paymentEvidence[dealId];
    if(!evidence?.payment_evidence_ref.trim()) { setError('Payment evidence reference is required.'); return; }
    if(!evidence.owner_confirmed_payment_cleared) {
      setError('Confirm that cleared funds were independently checked in the business account.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/crm/deals/'+dealId+'/verify-payment',{method:'POST',body:JSON.stringify(evidence)});
      setSuccess('Owner-attested cleared payment recorded. This deal is now Won.');
      await openBusiness(businessDetail.business.id);
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not verify payment.'); }
    finally { setLoading(false); }
  }

  async function openServicePackages(service:Service) {
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{packages:ServicePackage[]}>('/services/'+service.id+'/packages');
      setPackageMap({...packageMap,[service.id]:result.packages});
      setSelectedService(service);
      setPackageForm({name:'',description:'',price:'',currency:'PKR',scope:'',deliveryMin:'',deliveryMax:''});
    } catch(e) { setError(e instanceof Error?e.message:'Could not load service packages.'); }
    finally { setLoading(false); }
  }

  async function saveServicePackage(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!selectedService) return;
    const priceMinor=Math.round(Number(packageForm.price)*100);
    const scopeItems=packageForm.scope.split('\n').map(x=>x.trim()).filter(Boolean);
    const deliveryMin=packageForm.deliveryMin===''?null:Number(packageForm.deliveryMin);
    const deliveryMax=packageForm.deliveryMax===''?null:Number(packageForm.deliveryMax);
    if(!Number.isSafeInteger(priceMinor)||priceMinor<0) {
      setError('Enter a valid PKR package price within the supported amount limit.'); return;
    }
    if(scopeItems.length>30||scopeItems.some(item=>item.length>200)) {
      setError('Included scope supports up to 30 items, with 200 characters per item.'); return;
    }
    if([deliveryMin,deliveryMax].some(value=>value!==null&&(!Number.isSafeInteger(value)||value<0))||
      (deliveryMin!==null&&deliveryMax!==null&&deliveryMax<deliveryMin)) {
      setError('Delivery days must be non-negative whole numbers, and maximum cannot be lower than minimum.'); return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/services/'+selectedService.id+'/packages',{method:'POST',body:JSON.stringify({
        name:packageForm.name,description:packageForm.description,
        price_minor:priceMinor,currency:packageForm.currency,
        scope:scopeItems,
        delivery_days_min:deliveryMin,
        delivery_days_max:deliveryMax,
      })});
      setPackageForm({name:'',description:'',price:'',currency:'PKR',scope:'',deliveryMin:'',deliveryMax:''});
      setSuccess('Package saved as draft. It is not available for quoting until owner approval.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not save package.'); }
    finally { setLoading(false); }
  }

  async function updateServiceStatus(service:Service,status:string) {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/services/'+service.id,{method:'PATCH',body:JSON.stringify({status})});
      setSuccess('Service status updated.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update service.'); }
    finally { setLoading(false); }
  }

  async function updatePackageStatus(pkg:ServicePackage,status:string) {
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/service-packages/'+pkg.id,{method:'PATCH',body:JSON.stringify({status})});
      setSuccess('Package status updated.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update package.'); }
    finally { setLoading(false); }
  }

  async function saveAgencyProfile(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(member?.role!=='owner') return;
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{profile:AgencyProfile;note:string}>('/agency/profile',{
        method:'PATCH',body:JSON.stringify(agencyProfileForm),
      });
      setAgencyProfile(result.profile);
      setAgencyProfileForm({
        display_name:result.profile.display_name||'',
        legal_name:result.profile.legal_name||'',
        business_email:result.profile.business_email||'',
        business_phone:result.profile.business_phone||'',
        website_url:result.profile.website_url||'',
      });
      setAgencyIdentityEvidenceRef('');
      setAgencyIdentityLegalNameConfirmed(false);
      setAgencyIdentityAuthorityConfirmed(false);
      setSuccess('Agency profile saved. Legal identity and email ownership remain unverified.');
    } catch(e) { setError(e instanceof Error?e.message:'Could not save agency profile.'); }
    finally { setLoading(false); }
  }

  async function attestAgencyIdentity(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(member?.role!=='owner') return;
    if(!agencyIdentityLegalNameConfirmed||!agencyIdentityAuthorityConfirmed) {
      setError('Confirm that the legal name matches the official evidence and that you are authorised to attest for this agency.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{profile:AgencyProfile;note:string}>('/agency/profile/verify',{
        method:'POST',
        body:JSON.stringify({
          evidence_ref:agencyIdentityEvidenceRef,
          legal_name_matches_document:agencyIdentityLegalNameConfirmed,
          owner_authorized_to_attest:agencyIdentityAuthorityConfirmed,
        }),
      });
      setAgencyProfile(result.profile);
      setAgencyIdentityEvidenceRef('');
      setAgencyIdentityLegalNameConfirmed(false);
      setAgencyIdentityAuthorityConfirmed(false);
      setSuccess('Owner identity attestation recorded with its evidence reference. This is not third-party certification.');
    } catch(e) { setError(e instanceof Error?e.message:'Could not record agency identity attestation.'); }
    finally { setLoading(false); }
  }

  async function saveRegistrySource(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const isScoutOverpass=isScoutOverpassRegistryForm;
    const rate=Number(registryForm.rate_limit_per_minute);
    const daily=Number(registryForm.daily_limit);
    if(!Number.isInteger(rate)||rate<1||rate>(isScoutOverpass?1:60)||
       !Number.isInteger(daily)||daily<0||daily>(isScoutOverpass?10:1000)) {
      setError(isScoutOverpass
        ? 'SCOUT source registration is limited to 1 request per minute and 10 per day.'
        : 'Rate limit must be 1–60 per minute and daily quota must be 0–1000.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/compliance/sources',{method:'POST',body:JSON.stringify({
        ...registryForm,rate_limit_per_minute:rate,daily_limit:daily,
      })});
      setRegistryForm({name:'',base_url:'',source_type:'directory',terms_url:'',access_method:'manual_research',rate_limit_per_minute:'1',daily_limit:'20'});
      setSuccess('Source added for owner review. Automation remains disabled.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not add source.'); }
    finally { setLoading(false); }
  }

  async function reviewRegistrySource(source:RegistrySource,status:'under_review'|'approved'|'blocked',automationAllowed=false) {
    const reviewNotes=registryReviewNotes[source.id]||'';
    const minimum=status==='approved'?40:20;
    if(reviewNotes.trim().length<minimum) {
      setError(status==='approved'?'Approval needs at least 40 characters explaining the terms and permitted use.':'Add a review reason of at least 20 characters.');
      return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/compliance/sources/'+source.id,{method:'PATCH',body:JSON.stringify({
        status,automation_allowed:automationAllowed,review_notes:reviewNotes,
      })});
      setRegistryReviewNotes({...registryReviewNotes,[source.id]:''});
      setSuccess('Source review status updated with an evidence note.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update source.'); }
    finally { setLoading(false); }
  }

  async function saveRegistryQuotas(source:RegistrySource) {
    const isScoutOverpass=isScoutOverpassRegistryUrl(source.base_url);
    const maximumRateLimit=isScoutOverpass?1:60;
    const maximumDailyLimit=isScoutOverpass?10:1000;
    const draft=registryQuotaDrafts[source.id]||{
      rate_limit_per_minute:String(source.rate_limit_per_minute),
      daily_limit:String(source.daily_limit),
    };
    const rate=Number(draft.rate_limit_per_minute);
    const daily=Number(draft.daily_limit);
    if(!Number.isInteger(rate)||rate<1||rate>maximumRateLimit||
       !Number.isInteger(daily)||daily<0||daily>maximumDailyLimit) {
      setError(isScoutOverpass
        ? 'SCOUT is hard-capped at 1 request per minute and 10 per day.'
        : 'Rate limit must be 1–60 per minute and daily quota must be 0–1000.'); return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/compliance/sources/'+source.id,{
        method:'PATCH',body:JSON.stringify({rate_limit_per_minute:rate,daily_limit:daily}),
      });
      setRegistryQuotaDrafts(current=>{const next={...current};delete next[source.id];return next;});
      setSuccess(daily===0
        ? 'Source quota updated to zero. Any attached SCOUT adapter is disabled; source approval is unchanged.'
        : 'Source quotas updated. Existing source approval is unchanged; adapter activation remains a separate Owner action.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update source quotas.'); }
    finally { setLoading(false); }
  }

  async function toggleScoutAdapter(source:RegistrySource,enabled:boolean) {
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/compliance/sources/'+source.id+'/scout-adapter',{
        method:'PATCH',body:JSON.stringify({enabled}),
      });
      setSuccess(enabled
        ? 'SCOUT adapter enabled for this reviewed source. No request has been made; global pause and lead-discovery role gates still apply.'
        : 'SCOUT adapter disabled. No external request was made.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not update SCOUT adapter state.'); }
    finally { setLoading(false); }
  }

  async function runScoutSource(source:RegistrySource) {
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{run_id:string;candidate_count:number;rejected_count:number;candidates:ScoutCandidate[];message:string}>(
        '/agents/scout/sources/'+source.id+'/run',{method:'POST',body:JSON.stringify({})},
      );
      const preview=result.candidates.slice(0,3).map(item=>item.name).join(', ');
      setSuccess('SCOUT saved '+result.candidate_count+' unverified candidates'+(preview?': '+preview:'')+'. '+result.message);
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'SCOUT run did not start. Check the Owner, source, quota and pause gates.'); }
    finally { setLoading(false); }
  }


  async function reviewScoutCandidate(candidate:ScoutCandidate,review_status:'verified'|'rejected') {
    const form=scoutReviewForms[candidate.id]||{review_note:'',verification_url:''};
    if(form.review_note.trim().length<12) {
      setError('Owner review note must contain at least 12 characters.'); return;
    }
    if(review_status==='verified'&&!form.verification_url.trim()) {
      setError('Add an independent HTTPS business source before verifying this candidate.'); return;
    }
    setLoading(true); setError(''); setSuccess('');
    try {
      await api('/agents/scout/candidates/'+candidate.id+'/review',{
        method:'POST',body:JSON.stringify({
          review_status,review_note:form.review_note,
          verification_url:review_status==='verified'?form.verification_url:null,
        }),
      });
      setSuccess(review_status==='verified'
        ? candidate.name+' marked verified. This does not grant contact permission.'
        : candidate.name+' rejected. No CRM record or customer contact was created.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not record the SCOUT candidate review.'); }
    finally { setLoading(false); }
  }

  async function importScoutCandidate(candidate:ScoutCandidate) {
    setLoading(true); setError(''); setSuccess('');
    try {
      const result=await api<{business_id:string;business:{name:string}}>(
        '/agents/scout/candidates/'+candidate.id+'/import',{method:'POST',body:JSON.stringify({})},
      );
      setSuccess(result.business.name+' imported into CRM. Add and verify contact permission separately before any outreach.');
      await refreshWorkspace();
    } catch(e) { setError(e instanceof Error?e.message:'Could not import this reviewed candidate into CRM.'); }
    finally { setLoading(false); }
  }

  if(auth!=='ready') return <AccessGate state={auth} onBootstrap={bootstrap} busy={loading} error={error}/>;

  const myRole=member?.role||'viewer';
  const canManage= myRole==='owner'||myRole==='admin';
  const canManageTeam=myRole==='owner';
  const discoveryToday=karachiToday();
  const openLeads=businesses.filter(b=>!['won','lost','suppressed'].includes(b.pipeline_stage)).length;
  const filtered=businesses.filter(b=>{
    const q=search.trim().toLowerCase();
    return !q || [b.name,b.industry,b.city||'',b.domain||''].some(v=>v.toLowerCase().includes(q));
  });
  const projectCounts = {
    done:projectWorkItems.filter(item=>item.status==='done').length,
    partial:projectWorkItems.filter(item=>item.status==='partial').length,
    remaining:projectWorkItems.filter(item=>item.status==='remaining').length,
  };
  const visibleProjectItems=projectWorkItems.filter(item=>projectFilter==='all'||item.status===projectFilter);

  return <main className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Command size={20}/></div><div><strong>BRANDWALA</strong><span>DIGITAL STUDIO</span></div></div>
      <div className="workspace"><span className="workspace-dot"/> OWNER WORKSPACE <span className="chevron">⌄</span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Primary navigation">{navigation.map(item=>{
        const Icon=item.icon;
        if(item.name==='Project Status'&&!canManage) return null;
        if(item.name==='Client Journey Studio'&&!canManage) return null;
        if(item.name==='Team'&&!canManageTeam) return null;
        if((item.name==='AI Agents'||item.name==='Analytics')&&!canManage) return null;
        if(item.name==='Settings'&&myRole!=='owner') return null;
        if(item.name==='Demo Lab'&&!canViewDemoLab(myRole)) return null;
        if(item.name==='Conversations'&&!['owner','admin'].includes(myRole)) return null;
        if((item.name==='Proposals'||item.name==='Compliance')&&!canManage) return null;
        if(item.name==='Follow-ups'&&myRole==='viewer') return null;
        return <button type="button" key={item.name} aria-label={item.name} title={item.name} aria-current={section===item.name?'page':undefined} className={section===item.name?'nav-item active':'nav-item'} onClick={()=>{setSection(item.name);setError('');setSuccess('');}}>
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

        {section==='Demo Lab'&&canViewDemoLab(myRole)&&<HarbourTableDemo/>}

        {section==='Overview'&&<>
          <section className="notice"><div className="notice-icon"><CirclePause size={20}/></div><div><b>Assisted mode · Outbound activity paused</b><span>Research and CRM can be prepared, but no business is contacted automatically.</span></div><span className="notice-tag">SAFE BY DEFAULT</span></section>
          <section className="metrics-grid">
            <Metric label="TOTAL LEADS" value={String(overview.total_businesses)} note="Businesses in your CRM" icon={Users}/>
            <Metric label="QUALIFIED" value={String(overview.qualified_businesses)} note="Research-qualified records" icon={Search}/>
            <Metric label="OPEN OPPORTUNITIES" value={String(overview.open_opportunities)} note={overview.pending_payment_deals+" accepted deals pending payment"} icon={Handshake}/>
            {canManage&&<Metric label="VERIFIED REVENUE" value={"PKR "+(overview.verified_revenue.PKR_minor/100).toLocaleString()} note={overview.verified_revenue.PKR_deals+" owner-verified paid deals"} icon={ChartNoAxesCombined}/>} 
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
              <article className="panel next-panel"><div className="eyebrow">NEXT CHECKPOINT</div><h2>Implementation progress</h2><ul><li><span className="step-number done">✓</span> Repository and CI</li><li><span className="step-number done">✓</span> D1 database and schema</li><li><span className="step-number done">✓</span> Access identity and RBAC source</li><li><span className="step-number done">✓</span> Cloudflare Access deployment</li><li><span className="step-number">5</span> Lead discovery and first pilot</li></ul></article>
            </div>
          </section>
        </>}


        {section==='Project Status'&&canManage&&<>
          <section className="build-hero panel">
            <div className="build-hero-top">
              <div>
                <div className="eyebrow"><ShieldCheck size={14}/> BRANDWALA · IMPLEMENTATION CONTROL</div>
                <h2>What is built so far<span className="accent">.</span></h2>
                <p className="panel-subtitle">A live map of the modules delivered in this candidate. A built feature is not the same as a released or activated feature.</p>
              </div>
              <div className="build-state-stack">
                <span className="status-chip active">CORE MODULES IMPLEMENTED</span>
                <span className="status-chip disabled">RELEASE APPROVAL PENDING</span>
              </div>
            </div>
            <div className="build-stat-grid">
              <article><span>CRM BUSINESSES</span><b>{overview.total_businesses}</b><small>Current workspace records</small></article>
              <article><span>SERVICES</span><b>{services.length}</b><small>Catalog entries loaded</small></article>
              <article><span>AI ROLES</span><b>{agents.length||10}</b><small>All roles stay paused</small></article>
              <article><span>OPEN LEADS</span><b>{openLeads}</b><small>Not Won, Lost or Suppressed</small></article>
            </div>
            <div className="build-safety-strip">
              <div><span className="build-live-dot"/><b>Safety mode active</b><small>Scheduler {schedulerStatus.globally_paused?'paused':'not paused'}</small></div>
              <div><b>{schedulerStatus.enabled_agents}</b><small>Agents enabled</small></div>
              <div><b>{schedulerStatus.queued}</b><small>Tasks queued</small></div>
              <div><b>{schedulerStatus.running}</b><small>Tasks running</small></div>
              <div><b>OFF</b><small>Outbound customer messaging</small></div>
            </div>
          </section>

          <section className="project-board panel">
            <div className="project-board-heading">
              <div><div className="eyebrow">DELIVERY TRACKER · LIVE CHECKLIST</div><h2>Complete work breakdown</h2><p className="panel-subtitle">Filter the list to see what is built, what needs finishing and what is still waiting for approval or owner action.</p></div>
              <span className="count-pill">{projectWorkItems.length} WORK ITEMS</span>
            </div>
            <div className="project-progress-summary">
              <div><span>IMPLEMENTED IN CANDIDATE</span><b className="project-count-done">{projectCounts.done}</b><small>Code and module work present</small></div>
              <div><span>PARTLY COMPLETE</span><b className="project-count-partial">{projectCounts.partial}</b><small>Some setup / verification pending</small></div>
              <div><span>STILL REMAINING</span><b className="project-count-remaining">{projectCounts.remaining}</b><small>Approval, QA or release action</small></div>
            </div>
            <div className="project-filter-row" role="group" aria-label="Filter project work items">
              {([
                ['all','All work',projectWorkItems.length],
                ['done','Completed',projectCounts.done],
                ['partial','In progress',projectCounts.partial],
                ['remaining','Remaining',projectCounts.remaining],
              ] as const).map(([key,label,count])=><button key={key} type="button" aria-pressed={projectFilter===key} className={projectFilter===key?'project-filter active':'project-filter'} onClick={()=>setProjectFilter(key)}>{label}<span>{count}</span></button>)}
            </div>
            <div className="project-work-list">
              {visibleProjectItems.map(item=><article className="project-work-item" key={item.id}>
                <div className="project-work-main">
                  <div className="project-work-top"><span className="project-work-group">{item.group}</span><span className={'project-status '+item.status}>{item.status==='done'?'COMPLETED':item.status==='partial'?'IN PROGRESS':'REMAINING'}</span></div>
                  <b>{item.title}</b>
                  <p>{item.detail}</p>
                  <small>{item.owner}</small>
                </div>
                <button type="button" className="project-work-open" onClick={()=>setSection(item.destination)}>Open <span aria-hidden="true">↗</span></button>
              </article>)}
              {visibleProjectItems.length===0&&<div className="empty-state">No work items in this filter.</div>}
            </div>
            <div className="project-board-foot"><ShieldCheck size={16}/><span>Counts are checklist items, not a misleading completion percentage. “Completed” means implemented in the candidate; it does not imply live Preview or Production release.</span></div>
          </section>

          <div className="build-section-heading">
            <div><div className="eyebrow">DELIVERED CAPABILITIES</div><h2>Explore the workspace</h2></div>
            <span className="count-pill">9 MODULE AREAS</span>
          </div>
          <section className="build-module-grid">
            {[
              {title:'Leads & CRM',group:'SALES OPERATIONS',detail:'Business profiles, pipeline stages, CSV import provenance, field visits, customer discovery and evidence-based qualification.',metric:String(businesses.length)+' business records',destination:'Leads & CRM',icon:Layers3},
              {title:'Services & packages',group:'OFFER CATALOG',detail:'Service catalog, draft packages, scope, pricing and delivery ranges ready for Owner review.',metric:String(services.length)+' services loaded',destination:'Services',icon:BriefcaseBusiness},
              {title:'Research & scoring',group:'SCOUT · LENS · SIGNAL',detail:'Approved-source discovery controls, unverified candidate review, single-page website inspection and evidence-backed lead scores.',metric:String(scoutCandidates.length)+' SCOUT candidates',destination:'Leads & CRM',icon:Compass},
              {title:'Proposals & sales checks',group:'STUDIO · CLOSER',detail:'Proposal readiness, Owner approval, tax-evidence review, written acceptance and cleared-payment verification gates.',metric:String(proposals.length)+' proposals loaded',destination:'Proposals',icon:FileText},
              {title:'Conversations & consent',group:'RELAY · ECHO',detail:'Manual inbound capture, internal reply drafts, purpose/channel-specific permissions and channel suppression controls.',metric:String(relayMessages.length)+' inbound records',destination:'Conversations',icon:Inbox},
              {title:'10-role agent engine',group:'ORBIT · BEACON · PULSE',detail:'Task scheduling, queue diagnostics, dependent handoff approvals, internal digests and per-role pause controls.',metric:String(agents.length||10)+' roles · '+(schedulerStatus.globally_paused?'STOPPED':'READY'),destination:'AI Agents',icon:Bot},
              {title:'Analytics & follow-ups',group:'BEACON · PULSE',detail:'Funnel reporting, owner-verified revenue rules and internal follow-up reminders based on recorded customer commitments.',metric:beaconReport?'Analytics report loaded':pulseReport?'Follow-up report loaded':'Reports load on refresh',destination:'Analytics',icon:ChartNoAxesCombined},
              {title:'Compliance & data controls',group:'SOURCE REGISTRY · PRIVACY',detail:'Source approval and rate limits, opt-out suppression, evidence checks, retention preview and SCOUT import review.',metric:String(registrySources.length)+' sources · '+String(suppressionRecords.length)+' suppressions',destination:'Compliance',icon:ShieldCheck},
              {title:'Team & protected access',group:'CLOUDFLARE ACCESS · RBAC',detail:'Access-verified workspace identity, owner/admin/operator/viewer permissions and controlled member activation.',metric:String(team.length)+' team members',destination:'Team',icon:Users},
            ].map((item)=>{
              const Icon=item.icon;
              return <button className="build-module-card" type="button" key={item.title} onClick={()=>{setSection(item.destination);setError('');setSuccess('');}}>
                <div className="build-module-card-top"><span className="build-module-icon"><Icon size={19}/></span><span className="status-chip active">BUILT</span></div>
                <span className="build-module-group">{item.group}</span>
                <b>{item.title}</b>
                <p>{item.detail}</p>
                <div className="build-module-footer"><span>{item.metric}</span><span className="build-open-link">Open <span aria-hidden="true">↗</span></span></div>
              </button>;
            })}
          </section>

          <section className="build-release-grid">
            <article className="panel">
              <div className="eyebrow">SAFETY BOUNDARIES</div>
              <h2>Built to require human approval</h2>
              <div className="build-check-list">
                <div><ShieldCheck size={17}/><span><b>Outbound remains off</b><small>No customer email or WhatsApp sending is enabled from this workspace.</small></span></div>
                <div><CirclePause size={17}/><span><b>Agents remain stopped</b><small>Scheduler and individual agent controls keep internal execution paused.</small></span></div>
                <div><LockKeyhole size={17}/><span><b>Evidence before action</b><small>Contact permission, proposal approval and payment verification have separate checks.</small></span></div>
                <div><Activity size={17}/><span><b>Manual-first research</b><small>Public data is not consent; source approval and Owner review remain required.</small></span></div>
              </div>
            </article>
            <article className="panel">
              <div className="eyebrow">WHAT REMAINS BEFORE RELEASE</div>
              <h2>Release checkpoints</h2>
              <div className="build-gate-list">
                <div><span className="step-number done">✓</span><span><b>Core implementation</b><small>CRM, services, proposals, research and governance modules are in the candidate.</small></span></div>
                <div><span className="step-number">2</span><span><b>Exact-head CI</b><small>Re-run and confirm all tests on the latest commit.</small></span></div>
                <div><span className="step-number">3</span><span><b>Independent review</b><small>One non-author human must approve the complete current PR diff.</small></span></div>
                <div><span className="step-number">4</span><span><b>Owner release checks</b><small>Verify main-branch protection and complete authenticated Preview browser QA.</small></span></div>
                <div><span className="step-number">5</span><span><b>Separate deployment approval</b><small>Preview and Production each require explicit release approval and migration attestations.</small></span></div>
              </div>
              <div className="build-pr-link"><a href="https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30" target="_blank" rel="noreferrer">Open PR #30 and current CI <span aria-hidden="true">↗</span></a></div>
            </article>
          </section>
          <p className="build-footnote">This page shows implemented application capabilities and live workspace counters. It does not claim the candidate has been independently approved, deployed, or enabled in Production.</p>
        </>}

        {section==='Conversations'&&<>
          <section className="notice"><div className="notice-icon"><Inbox size={20}/></div><div><b>RELAY · Manual inbound inbox</b><span>Record a message that actually arrived. RELAY stores it verbatim for a human handover; it does not reply or send notifications.</span></div><span className="notice-tag">NO OUTBOUND</span></section>
          <section className="content-grid">
            <article className="panel data-panel"><div className="eyebrow">MANUAL MESSAGE CAPTURE</div><h2>Record an inbound message</h2><form className="registry-form" onSubmit={recordInboundMessage}>
              <label>Business<select required value={relayForm.business_id} onChange={e=>{const id=e.target.value;setRelayForm({...relayForm,business_id:id,contact_id:''});void loadRelayContacts(id);}}><option value="">Select a CRM business</option>{businesses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>Linked contact (required for ECHO drafts)<select value={relayForm.contact_id} onChange={e=>setRelayForm({...relayForm,contact_id:e.target.value})}><option value="">No linked contact</option>{relayContacts.map(item=><option key={item.id} value={item.id}>{item.display_name||item.business_email||item.business_phone||item.id}</option>)}</select></label>
              <div className="form-row"><label>Received through<select value={relayForm.channel} onChange={e=>setRelayForm({...relayForm,channel:e.target.value})}><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="phone">Phone call</option><option value="website">Website</option><option value="in_person">In person</option><option value="other">Other</option></select></label><label>Language code<input value={relayForm.language} maxLength={20} onChange={e=>setRelayForm({...relayForm,language:e.target.value})}/></label></div>
              <label>Message received<textarea required rows={5} maxLength={4000} value={relayForm.body} onChange={e=>setRelayForm({...relayForm,body:e.target.value})} placeholder="Paste or type the actual message received…"/></label>
              <p className="form-hint">Only record messages you actually received and are authorized to store. Do not include passwords, payment card details or unnecessary sensitive information.</p>
              <button className="primary-button" disabled={loading||!relayForm.business_id||!relayForm.body.trim()}><Plus size={15}/> Save inbound record</button>
            </form></article>
            <article className="panel"><div className="panel-heading"><div><div className="eyebrow">HUMAN HANDOVER</div><h2>Review before responding</h2></div><span className="status-chip disabled">OWNER REVIEW</span></div><div className="safety-note"><ShieldCheck size={17}/><span>RELAY does not interpret buying intent, promise pricing, create consent or contact the business. A human must decide the next action.</span></div></article>
          </section>
          <article className="panel data-panel"><div className="panel-heading"><div><div className="eyebrow">RECENT INBOUND RECORDS</div><h2>Conversation register</h2></div><span className="count-pill">{relayMessages.length} MESSAGES</span></div>
            {relayMessages.length===0?<div className="empty-state"><Inbox size={28}/><b>No inbound messages recorded</b><span>Only manually recorded inbound messages appear here.</span></div>:<div className="detail-list">{relayMessages.map(item=><div className="detail-list-row" key={item.message_id}><div><b>{item.business_name}{item.contact_name?' · '+item.contact_name:''}</b><span>{item.body}</span><small>{item.channel.replaceAll('_',' ')} · {new Date(item.created_at).toLocaleString()}</small><button type="button" className="secondary-button" disabled={loading||!item.contact_id} onClick={()=>void createEchoDraft(item.message_id)}>Prepare ECHO draft</button>{echoDraft?.message_id===item.message_id&&<div className="draft-preview"><b>Internal draft only · Not sent</b>{echoDraft.draft.subject&&<p><strong>Subject:</strong> {echoDraft.draft.subject}</p>}<textarea readOnly rows={9} value={echoDraft.draft.body}/><small>{echoDraft.draft.notes.join(' ')}</small></div>}</div><span className="status-chip disabled">INBOUND</span></div>)}</div>}
          </article>
        </>}

        {section==='Follow-ups'&&<>
          <section className="notice"><div className="notice-icon"><CalendarClock size={20}/></div><div><b>PULSE · Internal follow-up view</b><span>Dates come only from the latest recorded customer discovery for each business. Review markers are internal audit records only; no automatic tasks or customer notifications.</span></div><span className="notice-tag">MANUAL REVIEW</span></section>
          {!pulseReport?<section className="panel"><p className="muted">Loading PULSE report…</p></section>:<>
            <section className="metrics-grid">
              <Metric label="OVERDUE" value={String(pulseReport.overdue)} note="Agreed dates already passed" icon={CalendarClock}/>
              <Metric label="DUE TODAY" value={String(pulseReport.due_today)} note="Customer-agreed follow-up dates" icon={Handshake}/>
              <Metric label="UPCOMING" value={String(pulseReport.upcoming)} note="Future agreed follow-ups" icon={Activity}/>
              <Metric label="REVIEWED" value={String(pulseReport.reviewed)} note="Internal acknowledgement only" icon={ShieldCheck}/>
              <Metric label="TOTAL" value={String(pulseReport.total)} note="Latest discovery per business" icon={Users}/>
            </section>
            <article className="panel data-panel"><div className="panel-heading"><div><div className="eyebrow">CUSTOMER-AGREED NEXT STEPS</div><h2>Follow-up register</h2><p className="panel-subtitle">As of {pulseReport.as_of} · Karachi time</p></div><span className="count-pill">{pulseReport.total} RECORDS</span></div>
              {pulseReport.reminders.length===0?<div className="empty-state"><CalendarClock size={28}/><b>No agreed follow-ups recorded</b><span>Record a real customer discovery and its agreed follow-up date in Leads & CRM.</span></div>:<div className="detail-list">{pulseReport.reminders.map(item=><div className="detail-list-row" key={item.discovery_record_id}><div><b>{item.business_name}</b><span>{item.next_step}</span><small>Discovery {item.interaction_date} · Follow-up {item.follow_up_on}{item.reviewed_at?' · Reviewed '+new Date(item.reviewed_at).toLocaleString():''}</small>{['owner','admin','operator'].includes(myRole)&&<button type="button" className="secondary-button" disabled={loading} onClick={()=>void openBusiness(item.business_id)}>Open business profile</button>}{!item.reviewed_at&&<button type="button" className="secondary-button" disabled={loading} onClick={()=>void reviewPulseReminder(item.discovery_record_id)}>Mark reviewed</button>}</div><span className={'status-chip '+(item.reviewed_at?'active':item.status==='overdue'?'disabled':item.status==='due_today'?'pending':'active')}>{item.reviewed_at?'reviewed':item.status.replaceAll('_',' ')}</span></div>)}</div>}
            </article>
            <div className="safety-note"><ShieldCheck size={17}/><span>{pulseReport.notes.join(' ')}</span></div>
            <button className="secondary-button" onClick={()=>void refreshWorkspace()} disabled={loading}><RefreshCw size={15}/> Refresh follow-ups</button>
          </>}
        </>}

        {section==='Analytics'&&<>
          <section className="notice"><div className="notice-icon"><ChartNoAxesCombined size={20}/></div><div><b>BEACON · Read-only reporting</b><span>Live workspace counts only. No AI calls, task creation, external research or customer contact.</span></div><span className="notice-tag">READ ONLY</span></section>
          {!beaconReport?<section className="panel"><p className="muted">Loading BEACON report…</p></section>:<>
            <section className="metrics-grid">
              <Metric label="BUSINESSES" value={String(beaconReport.businesses.total)} note="Records in the sales pipeline" icon={Building2}/>
              <Metric label="DISCOVERY RECORDS" value={String(beaconReport.discovery_records.total)} note="Genuine customer interactions recorded" icon={Handshake}/>
              <Metric label="AGENT RUNS" value={String(beaconReport.execution.agent_runs_by_status.reduce((sum,item)=>sum+item.total,0))} note={beaconReport.agents.enabled+" agents currently enabled"} icon={Bot}/>
              <Metric label="VERIFIED REVENUE" value={beaconReport.deals.verified_revenue.map(item=>item.currency+' '+(item.total_minor/100).toLocaleString()).join(' · ')||'PKR 0'} note={beaconReport.deals.verified_revenue.reduce((sum,item)=>sum+item.deals,0)+" owner-verified paid deals"} icon={ChartNoAxesCombined}/>
            </section>
            <section className="content-grid">
              <article className="panel"><div className="panel-heading"><div><div className="eyebrow">SALES FUNNEL</div><h2>Businesses by stage</h2></div></div><div className="detail-list">{beaconReport.businesses.by_stage.length?beaconReport.businesses.by_stage.map(item=><div className="detail-list-row" key={item.stage}><div><b>{item.stage.replaceAll('_',' ')}</b><span>CRM pipeline</span></div><strong>{item.total}</strong></div>):<p className="muted">No business records yet.</p>}</div></article>
              <article className="panel"><div className="panel-heading"><div><div className="eyebrow">PROPOSALS & DEALS</div><h2>Commercial progress</h2></div></div><div className="detail-list">{beaconReport.proposals.by_status.map(item=><div className="detail-list-row" key={'p-'+item.status}><div><b>Proposal · {item.status}</b><span>Proposal records</span></div><strong>{item.total}</strong></div>)}{beaconReport.deals.by_status_and_verification.map(item=><div className="detail-list-row" key={'d-'+item.status+'-'+item.verification_status}><div><b>Deal · {item.status}</b><span>{item.verification_status} payment</span></div><strong>{item.total}</strong></div>)}{beaconReport.proposals.by_status.length===0&&beaconReport.deals.by_status_and_verification.length===0&&<p className="muted">No proposals or deals recorded.</p>}</div></article>
              <article className="panel"><div className="panel-heading"><div><div className="eyebrow">AUTOMATION HEALTH</div><h2>Task activity</h2></div></div><div className="detail-list">{beaconReport.execution.tasks_by_status.map(item=><div className="detail-list-row" key={item.status}><div><b>{item.status.replaceAll('_',' ')}</b><span>Tasks</span></div><strong>{item.total}</strong></div>)}{beaconReport.execution.agent_runs_by_status.map(item=><div className="detail-list-row" key={'r-'+item.status}><div><b>{item.status.replaceAll('_',' ')}</b><span>Agent runs</span></div><strong>{item.total}</strong></div>)}{beaconReport.execution.tasks_by_status.length===0&&beaconReport.execution.agent_runs_by_status.length===0&&<p className="muted">No task or agent-run activity.</p>}</div></article>
              <article className="panel"><div className="panel-heading"><div><div className="eyebrow">SERVICE CATALOG</div><h2>Active offers</h2></div></div><div className="scheduler-metrics"><div><span>ACTIVE SERVICES</span><b>{beaconReport.catalog.active_services}</b></div><div><span>ACTIVE PACKAGES</span><b>{beaconReport.catalog.active_packages}</b></div><div><span>AGENT ROLES</span><b>{beaconReport.agents.total}</b></div><div><span>ENABLED</span><b>{beaconReport.agents.enabled}</b></div></div></article>
              <article className="panel">
                <div className="panel-heading"><div><div className="eyebrow">FIRST-SALE READINESS</div><h2>Setup gates & sales milestones</h2><p className="panel-subtitle">Real saved records only. Empty or unverified items stay pending; nothing is inferred as a sale.</p></div><span className="notice-tag">READ ONLY</span></div>
                <div className="detail-list">
                  <div className="detail-list-row"><div><b>Legal name recorded</b><span>{beaconReport.first_sale.setup.legal_name_present?'Present · not proof of identity':'Missing'}</span></div><span className={'status-chip '+(beaconReport.first_sale.setup.legal_name_present?'active':'disabled')}>{beaconReport.first_sale.setup.legal_name_present?'RECORDED':'PENDING'}</span></div>
                  <div className="detail-list-row"><div><b>Owner evidence attestation recorded</b><span>Owner-reviewed evidence reference; not third-party certification</span></div><span className={'status-chip '+(beaconReport.first_sale.setup.legal_identity_verified?'active':'disabled')}>{beaconReport.first_sale.setup.legal_identity_verified?'OWNER ATTESTED':'PENDING'}</span></div>
                  <div className="detail-list-row"><div><b>Active services</b><span>At least one approved service required</span></div><strong>{beaconReport.first_sale.setup.active_services}</strong></div>
                  <div className="detail-list-row"><div><b>Active packages</b><span>At least one owner-published package required</span></div><strong>{beaconReport.first_sale.setup.active_packages}</strong></div>
                </div>
                <div className="panel-heading" style={{marginTop:20}}><div><div className="eyebrow">CUSTOMER MILESTONES</div><h3>Actual sales progress</h3></div></div>
                <div className="scheduler-metrics">
                  <div><span>CONFIRMED DISCOVERIES</span><b>{beaconReport.first_sale.milestones.confirmed_discoveries}</b></div>
                  <div><span>PROPOSALS CREATED</span><b>{beaconReport.first_sale.milestones.proposals_created}</b></div>
                  <div><span>ACCEPTED PROJECTS</span><b>{beaconReport.first_sale.milestones.accepted_projects}</b></div>
                  <div><span>VERIFIED PAID DEALS</span><b>{beaconReport.first_sale.milestones.verified_paid_deals}</b></div>
                </div>
                <p className="form-hint">A recorded legal name is not a verification. A proposal is not customer acceptance. Accepted scope is not revenue; only a deal with independently owner-verified cleared payment counts as a sale.</p>
              </article>
            </section>
            <div className="panel-foot">Generated {new Date(beaconReport.generated_at).toLocaleString()} · Revenue counts only deals marked Won with owner-verified payment.</div>
            <button className="secondary-button" onClick={()=>void refreshWorkspace()} disabled={loading}><RefreshCw size={15}/> Refresh report</button>
          </>}
        </>}

        {section==='AI Agents'&&<section className="agent-console">
          <article className="panel scheduler-control-panel">
            <div className="scheduler-control-heading">
              <div><div className="eyebrow">AUTONOMOUS TASK ENGINE · PHASE 4</div><h2>Scheduler control</h2><p className="panel-subtitle">One lightweight Cron wake-up every 15 minutes · agent times use their saved timezone.</p></div>
              <span className={'status-chip '+(schedulerStatus.globally_paused?'disabled':'active')}>{schedulerStatus.globally_paused?'STOPPED':'READY'}</span>
            </div>
            <div className="scheduler-metrics">
              <div><span>ENABLED AGENTS</span><b>{schedulerStatus.enabled_agents}</b></div>
              <div><span>QUEUED</span><b>{schedulerStatus.queued}</b></div>
              <div><span>RUNNING</span><b>{schedulerStatus.running}</b></div>
              <div><span>SUCCEEDED</span><b>{schedulerStatus.succeeded}</b></div>
              <div><span>FAILED</span><b>{schedulerStatus.failed}</b></div>
            </div>
            <div className="safety-note"><ShieldCheck size={17}/><span><b>Internal-only tasks:</b> most roles run a no-side-effect heartbeat. BEACON, PULSE and CLOSER provide deterministic internal digests; RELAY provides verbatim inbound handovers; SIGNAL checks saved score consistency and evidence completeness; STUDIO checks proposal readiness without drafting; SCOUT checks source registry approval without fetching sources; LENS audits saved owner-reviewed evidence without re-fetching websites; ECHO prepares internal drafts only for active permission-backed inbound requests and never sends; ORBIT audits task queues without changing them. No AI model calls, websites, lead discovery, emails, WhatsApp messages or customer contact.</span></div>
            {member?.role==='owner'&&<div className="scheduler-actions"><button className={schedulerStatus.globally_paused?'primary-button':'danger-button'} disabled={loading} onClick={()=>void toggleGlobalScheduler()}>{schedulerStatus.globally_paused?'Resume scheduler':'STOP ALL'}</button><span>{schedulerStatus.globally_paused?'Resume does not enable agents. Enable each agent separately.':'STOP ALL disables every agent and cancels queued/running tasks.'}</span></div>}
            {member?.role==='owner'&&<section className="beacon-once-panel">
              <div className="beacon-once-copy">
                <span className="eyebrow">PREVIEW-ONLY VALIDATION</span>
                <b>One-time BEACON dry-run</b>
                <p>Runs one read-only workspace snapshot. The app verifies Owner access, Preview environment, the outbound pause and an empty scheduler before temporarily enabling only BEACON.</p>
                <small>After the attempt, STOP ALL runs automatically. No AI calls, external research or customer messages.</small>
              </div>
              <button className="primary-button" disabled={loading} onClick={()=>void runPreviewBeaconOnce()}>{loading?'Running guarded test…':'Run BEACON once'}</button>
            </section>}
            {previewBeaconRunReport&&<section className="beacon-once-result">
              <div><span className="eyebrow">LATEST PREVIEW TEST</span><b>{previewBeaconRunReport.task_verified?'BEACON task succeeded':'BEACON task not fully verified'}</b></div>
              <div className="beacon-result-metrics">
                <span>Attempts <strong>{previewBeaconRunReport.attempts}</strong></span>
                <span>AI calls <strong>{previewBeaconRunReport.ai_calls}</strong></span>
                <span>Outbound <strong>{previewBeaconRunReport.outbound_messages}</strong></span>
              </div>
              <small>Task {previewBeaconRunReport.task_id} · {previewBeaconRunReport.safety_restored?'STOP ALL verified; all agents paused.':'Final safety state requires review.'}</small>
            </section>}
          </article>

          <article className="panel data-panel">
            <div className="panel-heading"><div><div className="eyebrow">ROLE-BASED WORKFLOWS</div><h2>Agent schedules</h2><p className="panel-subtitle">Default wake time 09:00 Asia/Karachi. All ten roles start disabled.</p></div><span className="count-pill">{agents.length} AGENTS</span></div>
            <div className="agent-schedule-grid">{agents.map(agent=><article className="agent-schedule-card" key={agent.id}>
              <div className="agent-schedule-top"><span className="agent-mark">{agent.name}</span><span className={'status-chip '+(agent.enabled?'active':'disabled')}>{agent.enabled?'DRY-RUN ON':'PAUSED'}</span></div>
              <b>{agent.role.replaceAll('_',' ')}</b><p>{agent.description}</p>
              <div className="agent-schedule-setting"><label>Daily wake time ({agent.timezone||'Asia/Karachi'})<input type="time" value={agentWakeTimes[agent.id]||safeWakeTime(agent.schedule_json)} onChange={e=>setAgentWakeTimes({...agentWakeTimes,[agent.id]:e.target.value})} disabled={member?.role!=='owner'}/></label></div>
              {member?.role==='owner'&&<div className="agent-schedule-actions">
                <button className="secondary-button" disabled={loading} onClick={()=>void updateAgent(agent,agent.enabled!==1)}>{agent.enabled?'Pause agent':'Enable dry-run'}</button>
                <button className="text-button" disabled={loading||agent.enabled!==1||schedulerStatus.globally_paused} onClick={()=>void runAgentNow(agent)}>Run now</button>
              </div>}
            </article>)}</div>
          </article>

          <article className="panel data-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">ORBIT · READ-ONLY DIAGNOSTICS</div><h2>Dependency blockers</h2><p className="panel-subtitle">Shows why queued tasks are waiting; this report never retries, edits or cancels tasks.</p></div>
              <button className="secondary-button" onClick={()=>void refreshWorkspace()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
            </div>
            <div className="scheduler-metrics">
              <div><span>BLOCKED TASKS</span><b>{orbitReport?.dependency_blocked??'—'}</b></div>
              <div><span>INVALID DECLARATIONS</span><b>{orbitReport?.invalid_dependency_declarations??'—'}</b></div>
            </div>
            {!orbitReport?<div className="empty-state"><CalendarClock size={24}/><b>ORBIT report unavailable</b><span>Refresh the workspace to load queue diagnostics.</span></div>:
              orbitReport.items.filter(item=>item.dependency_blockers.length>0||item.dependency_validation_error).length===0?
                <div className="empty-state"><ShieldCheck size={24}/><b>No dependency blockers found</b><span>Checked the latest queued, running and failed task records.</span></div>:
                <div className="detail-list">{orbitReport.items.filter(item=>item.dependency_blockers.length>0||item.dependency_validation_error).map(item=><div className="detail-list-row" key={item.task_id}><div><b>{item.agent_name} · {item.task_type}</b><span>Task {item.task_id.slice(0,12)} · {item.status}</span>{item.dependency_validation_error&&<small>Invalid declaration: {item.dependency_validation_error}</small>}{item.dependency_blockers.map(blocker=><small key={blocker.task_id}>Waiting for {blocker.task_id.slice(0,12)} · {blocker.status}{blocker.self_reference?' · self-reference':''}</small>)}</div><span className="status-chip disabled">BLOCKED</span></div>)}</div>}
            <div className="panel-foot">Latest report: {new Date(orbitReport?.generated_at||Date.now()).toLocaleString()} · Owner/admin read-only.</div>
          </article>

          <article className="panel data-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">ORBIT · OWNER APPROVAL GATE</div><h2>Internal handoff proposals</h2><p className="panel-subtitle">A proposal creates no task. Only Owner approval can queue one mapped internal child task.</p></div>
              <span className="count-pill">{orbitHandoffs.filter(item=>item.status==='pending').length} PENDING</span>
            </div>
            {member?.role==='owner'&&<div className="registry-form">
              <div className="form-row">
                <label>Succeeded parent task
                  <select value={handoffSourceTaskId} onChange={e=>setHandoffSourceTaskId(e.target.value)} disabled={loading}>
                    <option value="">Select completed internal task</option>
                    {agentTasks.filter(task=>task.status==='succeeded').map(task=><option key={task.id} value={task.id}>{task.agent_name} · {task.task_type} · {task.id.slice(0,8)}</option>)}
                  </select>
                </label>
                <label>Target internal role
                  <select value={handoffTargetAgentId} onChange={e=>setHandoffTargetAgentId(e.target.value)} disabled={loading}>
                    <option value="">Select target agent</option>
                    {agents.filter(agent=>agent.role!=='manager').map(agent=><option key={agent.id} value={agent.id}>{agent.name} · {agent.role.replaceAll('_',' ')} · {agent.enabled===1?'dry-run enabled':'paused'}</option>)}
                  </select>
                </label>
              </div>
              <p className="form-hint">The proposal only records an approval request. Approval requires the target agent to be enabled in dry-run mode and global outbound pause to remain on. If the scheduler is globally paused, the approved child task stays queued and does not execute.</p>
              <button type="button" className="primary-button" disabled={loading||!handoffSourceTaskId||!handoffTargetAgentId||!agentTasks.some(task=>task.id===handoffSourceTaskId&&task.status==='succeeded')} onClick={()=>void proposeOrbitHandoff()}><ShieldCheck size={15}/> Create approval proposal</button>
            </div>}
            {orbitHandoffs.length===0?<div className="empty-state"><ShieldCheck size={24}/><b>No handoff approvals yet</b><span>Owner proposals appear here. No task is created until an Owner approves.</span></div>:
              <div className="detail-list">{orbitHandoffs.map(approval=>{
                const target=agents.find(agent=>agent.id===approval.target_agent_id);
                const targetReady=!!target&&target.enabled===1&&target.status==='dry_run';
                return <div className="detail-list-row" key={approval.id}>
                  <div>
                    <b>{approval.parent_agent_name} · {approval.parent_task_type} → {approval.target_agent_name||'Unknown target'}</b>
                    <span>{approval.target_role?.replaceAll('_',' ')} · {approval.task_type||'Task mapping unavailable'} · Parent {approval.parent_task_id.slice(0,10)}</span>
                    <small>Requested {new Date(approval.requested_at).toLocaleString()}{approval.decided_at?' · Decided '+new Date(approval.decided_at).toLocaleString():''}</small>
                    {approval.child_task_id&&<small>Child task {approval.child_task_id.slice(0,10)} · {approval.child_task_status||'queued'}</small>}
                    {approval.status==='pending'&&!targetReady&&<small>Target role is paused. Enable it in dry-run before approval.</small>}
                    {approval.decision_reason&&<small>Decision note: {approval.decision_reason}</small>}
                    {approval.status==='pending'&&member?.role==='owner'&&<div className="registry-actions">
                      <button type="button" className="secondary-button" disabled={loading||!targetReady} onClick={()=>void decideOrbitHandoff(approval,'approve')}>Approve & queue</button>
                      <button type="button" className="text-button" disabled={loading} onClick={()=>void decideOrbitHandoff(approval,'reject')}>Reject</button>
                    </div>}
                  </div>
                  <span className={'status-chip '+(approval.status==='approved'?'active':approval.status==='rejected'?'disabled':'draft')}>{approval.status.replaceAll('_',' ')}</span>
                </div>;
              })}</div>}
            <div className="panel-foot">Owner proposes and decides. Admin can review. Operator/Viewer cannot read or decide. No AI provider, customer message or external action is part of a handoff.</div>
          </article>

          <article className="panel data-panel">
            <div className="panel-heading"><div><div className="eyebrow">TASK HISTORY</div><h2>Recent scheduler tasks</h2><p className="panel-subtitle">Every task uses an idempotency key and a bounded retry limit.</p></div><button className="secondary-button" onClick={()=>void refreshWorkspace()}><RefreshCw size={15}/> Refresh</button></div>
            {agentTasks.length===0?<div className="empty-state"><CalendarClock size={26}/><b>No tasks yet</b><span>Task results appear only after an approved role is enabled and the scheduler is resumed. STOP ALL keeps the queue paused.</span></div>:<div className="table-scroll"><table className="data-table"><thead><tr><th>AGENT</th><th>TYPE</th><th>STATUS</th><th>RESULT / ACTIVITY</th><th>ATTEMPTS</th><th>RUN AFTER</th><th>ACTION</th></tr></thead><tbody>{agentTasks.map(task=><tr key={task.id}><td><b>{task.agent_name}</b><span>{task.id.slice(0,8)}</span></td><td>{task.task_type}</td><td><span className={'status-chip '+(task.status==='succeeded'?'active':task.status==='failed'?'disabled':'draft')}>{task.status}</span></td><td><span className="task-output">{agentTaskSummary(task)}</span></td><td>{task.attempts}/{task.max_attempts}</td><td>{task.run_after}</td><td>{task.status==='queued'&&member?.role==='owner'?<button className="text-button" onClick={()=>void cancelAgentTask(task)}>Cancel</button>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
          </article>
        </section>}


        {section==='Client Journey Studio'&&canManage&&<>
          <section className="journey-hero panel">
            <div className="eyebrow"><MessageCircle size={14}/> BRANDWALA · CLIENT EXPERIENCE PREVIEW</div>
            <h2>Start with the client's goal<span className="accent">.</span></h2>
            <p className="panel-subtitle">A simple, one-question-at-a-time discovery journey that prepares a tailored draft service plan. Internal prototype only: no client contact, AI provider call or personal-data storage.</p>
            <div className="journey-steps"><div className="journey-step-track"><span style={{width:(Math.min(journeyStep+1,8)/8*100)+'%'}}/></div><div className="journey-step-meta"><span>STEP {Math.min(journeyStep+1,8)} OF 8</span><b>{Math.round(Math.min(journeyStep+1,8)/8*100)}% COMPLETE</b></div></div>
          </section>
          {journeyStep<8&&<section className="journey-layout">
            <article className="panel journey-card">
              {journeyStep===0&&<>
                <div className="eyebrow">FIRST, THE GOAL</div><h3>What would you like to improve in your business?</h3><p>Choose the closest option. You can explain more later.</p>
                <div className="journey-options">{['I need a professional website','I want more enquiries from Google','I want to answer customer questions automatically','I need better branding or graphics','I want to sell products online','I am not sure — help me decide'].map(option=><button type="button" className={journeyForm.goal===option?'journey-option selected':'journey-option'} onClick={()=>setJourneyForm({...journeyForm,goal:option})} key={option}>{option}<span>{journeyForm.goal===option?'SELECTED':'CHOOSE'}</span></button>)}</div>
              </>}
              {journeyStep===1&&<><div className="eyebrow">ABOUT THE BUSINESS</div><h3>What is your business called?</h3><p>Use the name customers know.</p><label className="journey-label">Business name<input className="journey-input" maxLength={120} value={journeyForm.business_name} onChange={e=>setJourneyForm({...journeyForm,business_name:e.target.value})} placeholder="e.g. The Coffee House"/></label></>}
              {journeyStep===2&&<><div className="eyebrow">CURRENT PRESENCE</div><h3>Do you already have a website?</h3><p>Optional. Leave it blank if you are starting from zero.</p><label className="journey-label">Website address<input className="journey-input" maxLength={500} value={journeyForm.website_url} onChange={e=>setJourneyForm({...journeyForm,website_url:e.target.value})} placeholder="https://example.com"/></label></>}
              {journeyStep===3&&<><div className="eyebrow">YOUR MARKET</div><h3>Where do you serve customers?</h3><p>City, country or online/global is enough.</p><label className="journey-label">Business location<input className="journey-input" maxLength={120} value={journeyForm.location} onChange={e=>setJourneyForm({...journeyForm,location:e.target.value})} placeholder="e.g. Karachi, Pakistan"/></label></>}
              {journeyStep===4&&<><div className="eyebrow">YOUR CUSTOMERS</div><h3>Who do you most want to reach?</h3><p>Describe your ideal customers in a few words.</p><label className="journey-label">Target customers<textarea className="journey-input journey-textarea" maxLength={500} value={journeyForm.audience} onChange={e=>setJourneyForm({...journeyForm,audience:e.target.value})} placeholder="e.g. Families nearby, online shoppers, small businesses…"/></label></>}
              {journeyStep===5&&<><div className="eyebrow">BUDGET</div><h3>What budget range feels comfortable?</h3><p>This helps us recommend a realistic scope. You can choose unsure.</p><div className="journey-options">{['Under PKR 25,000','PKR 25,000–50,000','PKR 50,000–100,000','PKR 100,000+','Not sure yet'].map(option=><button type="button" className={journeyForm.budget===option?'journey-option selected':'journey-option'} onClick={()=>setJourneyForm({...journeyForm,budget:option})} key={option}>{option}<span>{journeyForm.budget===option?'SELECTED':'CHOOSE'}</span></button>)}</div></>}
              {journeyStep===6&&<><div className="eyebrow">TIMELINE</div><h3>When would you like to get started?</h3><p>We will confirm a realistic delivery date after reviewing the scope.</p><div className="journey-options">{['As soon as possible','Within 2–4 weeks','Within 1–3 months','Flexible'].map(option=><button type="button" className={journeyForm.timeline===option?'journey-option selected':'journey-option'} onClick={()=>setJourneyForm({...journeyForm,timeline:option})} key={option}>{option}<span>{journeyForm.timeline===option?'SELECTED':'CHOOSE'}</span></button>)}</div></>}
              {journeyStep===7&&<><div className="eyebrow">HOW CAN WE REPLY?</div><h3>Where should our team reach you?</h3><p>Provide at least one contact method. We will not send anything from this preview.</p><div className="journey-contact-grid"><label className="journey-label">Your name<input className="journey-input" maxLength={100} value={journeyForm.contact_name} onChange={e=>setJourneyForm({...journeyForm,contact_name:e.target.value})} placeholder="Your name"/></label><label className="journey-label">Email (optional)<input className="journey-input" type="email" maxLength={254} value={journeyForm.email} onChange={e=>setJourneyForm({...journeyForm,email:e.target.value})} placeholder="you@example.com"/></label><label className="journey-label">Phone / WhatsApp (optional)<input className="journey-input" maxLength={40} value={journeyForm.phone} onChange={e=>setJourneyForm({...journeyForm,phone:e.target.value})} placeholder="+92…"/></label></div><label className="journey-consent"><input type="checkbox" checked={journeyForm.consent} onChange={e=>setJourneyForm({...journeyForm,consent:e.target.checked})}/> I agree that Brandwala may save this enquiry so its team can review and respond. I understand this is an internal preview.</label></>}
              <div className="journey-actions">{journeyStep>0&&<button type="button" className="secondary-button" onClick={()=>{setJourneyStep(journeyStep-1);setJourneyCopied(false);}}>Back</button>}<span/>{journeyStep<7?<button type="button" className="primary-button" disabled={(journeyStep===1&&!journeyForm.business_name.trim())||(journeyStep===4&&!journeyForm.audience.trim())} onClick={()=>setJourneyStep(journeyStep+1)}>Continue <span>→</span></button>:<button type="button" className="primary-button" disabled={!journeyForm.contact_name.trim()||(!journeyForm.email.trim()&&!journeyForm.phone.trim())||!journeyForm.consent} onClick={()=>setJourneyStep(8)}>Review enquiry <span>→</span></button>}</div>
            </article>
            <aside className="journey-side panel"><div className="eyebrow">WHY THIS IS DIFFERENT</div><h3>We don't just audit. We prepare the next step.</h3><ul><li>Understand the client's actual goal</li><li>Recommend a relevant service, not a generic report</li><li>Prepare a scoped plan and demo for review</li><li>Keep price, timeline and delivery transparent</li><li>Get approval before messages or live changes</li></ul><div className="journey-note"><ShieldCheck size={16}/> No AI provider, external message, payment or website change is triggered in this preview.</div></aside>
          </section>}
          {journeyStep===8&&<section className="panel journey-review"><div className="eyebrow">DISCOVERY SUMMARY</div><h3>Review the client's brief</h3><p className="panel-subtitle">This preview keeps the details in browser memory only. Nothing is submitted or stored.</p>
            <div className="journey-plan-card"><div className="eyebrow">SUGGESTED BRANDWALA SOLUTION · DRAFT</div><h4>{journeyPlan.service}</h4><p>{journeyPlan.outcome}</p><div className="journey-plan-columns"><div><b>Potential deliverables</b><ul>{journeyPlan.deliverables.map(item=><li key={item}>{item}</li>)}</ul></div><div><b>Human review needed</b><ul>{journeyPlan.reviewNotes.map(item=><li key={item}>{item}</li>)}</ul></div></div><small>Rule-based draft suggestion only — not an AI-generated quote, confirmed scope, price or delivery commitment.</small></div>
            <pre>{journeyBrief}</pre><div className="journey-actions"><button className="secondary-button" onClick={()=>{setJourneyStep(7);setJourneyCopied(false);}}>Edit answers</button><button className="primary-button" onClick={async()=>{try{await navigator.clipboard.writeText(journeyBrief);setJourneyCopied(true);}catch{setError('Clipboard access was unavailable. You can select and copy the brief manually.');}}}>{journeyCopied?'Copied ✓':'Copy discovery brief'}</button><button className="secondary-button" onClick={()=>{setJourneyForm({goal:'I need a professional website',business_name:'',website_url:'',location:'',audience:'',budget:'Not sure yet',timeline:'Flexible',contact_name:'',email:'',phone:'',consent:false});setJourneyStep(0);setJourneyCopied(false);}}>Start a new preview</button></div></section>}
          <div className="journey-disclaimer"><b>Release limitation:</b> this is an owner/admin-only prototype inside the protected workspace. A real public client journey needs a separately protected public intake route, server-side consent capture, retention/deletion controls, abuse protection and human review. It is not yet connected to a public website or CRM.</div>
        </>}

                {section==='Leads & CRM'&&<section className="panel data-panel">
          <div className="panel-heading"><div><div className="eyebrow">CUSTOMER RELATIONSHIPS</div><h2>Business pipeline</h2><p className="panel-subtitle">{businesses.length} business records · manual and approved-source entries</p></div><div className="crm-actions">{canManage&&<button className="secondary-button" onClick={()=>{setImportError('');setImportPreview(null);setShowImport(true);}}><FileText size={15}/> Import CSV</button>}{myRole!=='viewer'&&<button className="primary-button" onClick={()=>setShowBusiness(true)}><Plus size={16}/> Add business</button>}</div></div>
          <div className="table-toolbar"><div className="search-field"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search business, industry or city"/></div><button className="secondary-button" onClick={()=>void refreshWorkspace()}><RefreshCw size={15}/> Refresh</button></div>
          {filtered.length===0?<div className="empty-state"><Building2 size={27}/><b>{businesses.length===0?'No businesses added yet':'No matching businesses'}</b><span>{businesses.length===0?(myRole==='viewer'?'No business records are available yet. Ask an Owner/Admin to add the first prospect.':`Add your first prospect manually${canManage?' or import a CSV':''}. Agents remain paused.`):'No business records match your current search. Try another name, industry or city.'}</span>{businesses.length===0&&myRole!=='viewer'&&<button className="primary-button" onClick={()=>setShowBusiness(true)}><Plus size={15}/> Add first business</button>}{businesses.length>0&&<button className="text-button" onClick={()=>setSearch('')}>Clear search</button>}</div>:<div className="table-scroll"><table className="data-table"><thead><tr><th>BUSINESS</th><th>INDUSTRY</th><th>LOCATION</th><th>STAGE</th><th>PRIORITY</th></tr></thead><tbody>{filtered.map(b=><tr key={b.id}><td><button type="button" className="text-button business-open" onClick={()=>void openBusiness(b.id)} disabled={myRole==='viewer'} title={myRole==='viewer'?'Viewer access is limited to the business list':'Open business profile'}>{b.name}</button><span>{b.domain||'Website not recorded'}</span></td><td>{b.industry}</td><td>{b.city||'—'}</td><td><select value={b.pipeline_stage} onChange={e=>void updateStage(b.id,e.target.value)} disabled={myRole==='viewer'||['proposal','won'].includes(b.pipeline_stage)} title={['proposal','won'].includes(b.pipeline_stage)?'This stage is controlled by customer acceptance and verified-payment workflows.':''}>{['new','researched','qualified','approval','contacted','interested','proposal','won','lost','suppressed'].map(s=><option value={s} key={s} disabled={['proposal','won'].includes(s)&&s!==b.pipeline_stage}>{s.replace('_',' ')}</option>)}</select></td><td><span className={'priority '+b.priority}>{b.priority}</span></td></tr>)}</tbody></table></div>}
          {canManage&&<div className="import-history"><div className="detail-section-heading"><h3>Recent CSV imports</h3><span>{importBatches.length} batches</span></div>{importBatches.length===0?<p className="muted">No CSV imports yet.</p>:<div className="import-history-list">{importBatches.slice(0,5).map(batch=><div className="import-history-row" key={batch.id}><div><b>{batch.file_name}</b><span>{batch.created_at}{batch.source_description?' · '+batch.source_description:''}</span></div><span>{batch.created_rows} added · {batch.duplicate_rows} duplicates · {batch.invalid_rows} invalid</span></div>)}</div>}</div>}
        </section>}


        {section==='Compliance'&&<section className="panel data-panel">
          <div className="panel-heading"><div><div className="eyebrow">PERMITTED DATA GOVERNANCE</div><h2>Source registry</h2><p className="panel-subtitle">Only owner-approved documented APIs may later be enabled for automated discovery.</p></div><span className="count-pill">{registrySources.length} SOURCES</span></div>
          <div className="safety-note"><ShieldCheck size={17}/><span>New sources start under review. Public availability alone does not grant commercial reuse or marketing permission.</span></div>
          <article className="privacy-review-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">CHANNEL SAFETY</div><h2>Contact suppression list</h2><p className="panel-subtitle">Recorded opt-outs and legal/risk holds block matching ECHO drafts for that exact channel. Hashes are pseudonymous identifiers, not encryption.</p></div>
              <span className="count-pill">{suppressionRecords.length} ACTIVE</span>
            </div>
            {suppressionRecords.length===0?<div className="empty-state"><ShieldCheck size={24}/><b>No channel suppressions recorded</b><span>Record an opt-out from the relevant business profile. No outbound sender is enabled.</span></div>:<div className="detail-list">
              {suppressionRecords.map(item=><div className="detail-list-row" key={item.id}>
                <div><b>{item.channel} · {item.reason.replaceAll('_',' ')}</b><span>{item.contact_name||item.contact_id?.slice(0,12)||'Reference unavailable'}{item.business_name?' · '+item.business_name:''} · hash {item.contact_fingerprint.slice(0,12)}…</span><small>Recorded {new Date(item.created_at).toLocaleString()}</small></div>
                {myRole==='owner'&&<button type="button" className="text-button" disabled={loading} onClick={()=>{setSuppressionRemovalId(item.id);setSuppressionRemovalForm({reason:'customer_reconsented',evidence_ref:''});}}>Prepare removal</button>}
              </div>)}
            </div>}
            {myRole==='owner'&&suppressionRemovalId&&<form className="registry-form" onSubmit={removeContactSuppression}>
              <div className="detail-section-heading"><h3>Remove selected suppression</h3><span>Owner only</span></div>
              <label>Removal reason<select required value={suppressionRemovalForm.reason} onChange={e=>setSuppressionRemovalForm({...suppressionRemovalForm,reason:e.target.value})}><option value="customer_reconsented">Customer explicitly re-consented</option><option value="incorrect_entry">Incorrect entry</option><option value="duplicate_entry">Duplicate entry</option></select></label>
              <label>Evidence reference<input required minLength={8} maxLength={200} value={suppressionRemovalForm.evidence_ref} onChange={e=>setSuppressionRemovalForm({...suppressionRemovalForm,evidence_ref:e.target.value})} placeholder="New consent or correction record ID — no raw email/phone"/></label>
              <p className="form-hint">Only remove a suppression after checking the evidence. Removal does not create or send a message and does not grant a contact permission.</p>
              <div className="button-row"><button type="button" className="secondary-button" onClick={()=>setSuppressionRemovalId('')}>Cancel</button><button className="primary-button" disabled={loading||!suppressionRemovalForm.evidence_ref.trim()}>Remove with audit record</button></div>
            </form>}
          </article>
          {registrySources.length===0?<div className="empty-state"><Globe2 size={28}/><b>No sources registered</b><span>Add a source and review its terms before any discovery adapter is connected.</span></div>:<div className="registry-list">{registrySources.map(source=><article className="registry-card" key={source.id}>
            <div className="registry-main"><div><b>{source.name}</b>{source.base_url&&<a href={source.base_url} target="_blank" rel="noreferrer">{source.base_url}</a>}<span>{source.source_type.replaceAll('_',' ')} · {source.access_method.replaceAll('_',' ')}</span>{source.terms_url&&<a href={source.terms_url} target="_blank" rel="noreferrer">Terms of use</a>}{source.url_validation_error&&<span className="muted">This legacy source has an unsafe URL and cannot be approved. Block it, then register a replacement with clean HTTPS URLs.</span>}</div><span className={'status-chip '+source.status}>{source.status.replaceAll('_',' ')}</span></div>
            <div className="registry-meta"><span>Rate limit: {source.rate_limit_per_minute}/min</span><span>Daily quota: {source.daily_limit}</span><span>Automation: {source.automation_allowed?'enabled':'off'}</span></div>
            {myRole==='owner'&&<div className="form-row registry-quota-editor">
              <label>{isScoutOverpassRegistryUrl(source.base_url)?'Requests per minute (SCOUT max 1)':'Requests per minute'}<input type="number" min="1" max={isScoutOverpassRegistryUrl(source.base_url)?1:60} value={registryQuotaDrafts[source.id]?.rate_limit_per_minute??String(source.rate_limit_per_minute)} onChange={e=>setRegistryQuotaDrafts(current=>({...current,[source.id]:{rate_limit_per_minute:e.target.value,daily_limit:current[source.id]?.daily_limit??String(source.daily_limit)}}))}/></label>
              <label>{isScoutOverpassRegistryUrl(source.base_url)?'Daily request cap (SCOUT max 10)':'Daily request cap'}<input type="number" min="0" max={isScoutOverpassRegistryUrl(source.base_url)?10:1000} value={registryQuotaDrafts[source.id]?.daily_limit??String(source.daily_limit)} onChange={e=>setRegistryQuotaDrafts(current=>({...current,[source.id]:{rate_limit_per_minute:current[source.id]?.rate_limit_per_minute??String(source.rate_limit_per_minute),daily_limit:e.target.value}}))}/></label>
              <button type="button" className="secondary-button" disabled={loading} onClick={()=>void saveRegistryQuotas(source)}>Save quotas</button>
              {isScoutOverpassRegistryUrl(source.base_url)&&<small className="muted">SCOUT runtime hard cap: 1 request/minute and 10/day.</small>}
            </div>}
            {canManageTeam&&<div className="registry-actions">
              <label className="registry-review-note">Owner review evidence
                <textarea value={registryReviewNotes[source.id]||''} onChange={e=>setRegistryReviewNotes({...registryReviewNotes,[source.id]:e.target.value})} placeholder="Record what terms you checked, permitted use, restrictions and why this source is suitable." rows={3} maxLength={2000}/>
                <small>40+ characters to approve; 20+ to return or block. Generic approval notes are rejected.</small>
              </label>
              <button className="secondary-button" disabled={loading} onClick={()=>void reviewRegistrySource(source,'under_review',false)}>Return to review</button>
              <button className="secondary-button" disabled={loading||source.url_validation_error} title={source.url_validation_error?'Block this legacy entry and register a clean replacement.':''} onClick={()=>void reviewRegistrySource(source,'approved',false)}>Approve manual use</button>
              {source.access_method==='documented_api'&&source.terms_url&&<button className="secondary-button" disabled={loading||source.url_validation_error} title={source.url_validation_error?'Block this legacy entry and register a clean replacement.':''} onClick={()=>void reviewRegistrySource(source,'approved',true)}>Approve API automation</button>}
              {source.base_url==='https://overpass.private.coffee/api/interpreter'&&source.terms_url==='https://overpass.private.coffee/'&&<button className="secondary-button" disabled={loading||source.url_validation_error||source.status!=='approved'||source.automation_allowed!==1} onClick={()=>void toggleScoutAdapter(source,source.adapter_enabled!==1)}>{source.adapter_enabled===1?'Disable SCOUT adapter':'Enable SCOUT adapter'}</button>}
              {source.adapter_enabled===1&&<button className="primary-button" disabled={loading||schedulerStatus.globally_paused||!agents.some(agent=>agent.role==='lead_discovery'&&agent.enabled===1&&agent.status==='dry_run')} title={schedulerStatus.globally_paused?'Global agent pause is active.': 'Run one bounded, owner-triggered research query.'} onClick={()=>void runScoutSource(source)}>Run SCOUT once</button>}
              <button className="text-button" disabled={loading} onClick={()=>void reviewRegistrySource(source,'blocked',false)}>Block source</button>
            </div>}
          </article>)}</div>}
          {myRole==='owner'&&<form className="registry-form" onSubmit={saveRegistrySource}>
            <div className="detail-section-heading"><h3>Register a source</h3><span>Owner only</span></div>
            <div className="form-row"><label>Source name<input required value={registryForm.name} onChange={e=>setRegistryForm({...registryForm,name:e.target.value})} placeholder="Official website / directory"/></label><label>Base URL<input type="url" required value={registryForm.base_url} onChange={e=>setRegistryForm(current=>{const value=e.target.value;const scout=isScoutOverpassRegistryUrl(value);return {...current,base_url:value,...(scout?{rate_limit_per_minute:'1',daily_limit:'10'}:{})};})} placeholder="https://example.org"/></label></div>
            <div className="form-row"><label>Source type<select value={registryForm.source_type} onChange={e=>setRegistryForm({...registryForm,source_type:e.target.value})}><option value="official_website">Official website</option><option value="directory">Business directory</option><option value="open_dataset">Open dataset</option><option value="referral">Referral source</option><option value="manual_import">Manual import</option><option value="search_api">Search API</option></select></label><label>Access method<select value={registryForm.access_method} onChange={e=>setRegistryForm({...registryForm,access_method:e.target.value})}><option value="manual_research">Manual research</option><option value="documented_api">Documented API</option><option value="owner_provided">Owner provided</option><option value="manual_import">Manual import</option></select></label></div>
            <label>Terms / usage policy URL (required for documented API)<input type="url" value={registryForm.terms_url} onChange={e=>setRegistryForm({...registryForm,terms_url:e.target.value})} placeholder="https://example.org/terms"/></label>
            <div className="form-row"><label>{isScoutOverpassRegistryForm?'Rate limit (SCOUT max 1/min)':'Rate limit per minute'}<input type="number" min="1" max={isScoutOverpassRegistryForm?1:60} value={registryForm.rate_limit_per_minute} onChange={e=>setRegistryForm({...registryForm,rate_limit_per_minute:e.target.value})}/></label><label>{isScoutOverpassRegistryForm?'Daily quota (SCOUT max 10)':'Daily item limit'}<input type="number" min="0" max={isScoutOverpassRegistryForm?10:1000} value={registryForm.daily_limit} onChange={e=>setRegistryForm({...registryForm,daily_limit:e.target.value})}/></label></div>
            <p className="form-hint">Registration does not approve a source. It starts under review with automation disabled. Approving automation requires a documented API and an HTTPS terms URL.{isScoutOverpassRegistryForm?' SCOUT safety cap: 1 request/minute and 10/day.':''}</p>
            <button className="primary-button" disabled={loading}><Plus size={15}/> Register source for review</button>
          </form>}
          <article className="privacy-review-panel">
            <div className="panel-heading"><div><div className="eyebrow">SCOUT · OPENSTREETMAP</div><h2>Research candidates</h2><p className="panel-subtitle">Map records are unverified until independent Owner review. Public listing data never grants permission to contact.</p></div><span className="status-chip draft">{scoutCandidates.length} RECORDS</span></div>
            {scoutCandidates.length===0
              ? <div className="empty-state"><b>No research candidates saved</b><span>SCOUT is currently paused. Candidate records will appear here only after a separately approved, Owner-triggered source run; this page does not start discovery.</span></div>
              : <div className="detail-list">{scoutCandidates.slice(0,30).map(candidate=>{
              const form=scoutReviewForms[candidate.id]||{review_note:'',verification_url:''};
              return <div className="detail-list-row" key={candidate.id}>
                <div><b>{candidate.name} · {candidate.amenity}</b><span>{[candidate.suburb,candidate.street,candidate.postcode,candidate.cuisine].filter(Boolean).join(' · ')||'No additional location details recorded'}</span>{candidate.website_url&&<a href={candidate.website_url} target="_blank" rel="noreferrer">Business website</a>}<a href={candidate.source_url} target="_blank" rel="noreferrer">OpenStreetMap source record</a>
                  {myRole==='owner'&&candidate.review_status==='unverified'&&<div className="registry-review-note">
                    <label>Independent HTTPS verification source<input type="url" maxLength={1000} value={form.verification_url} onChange={e=>setScoutReviewForms(current=>({...current,[candidate.id]:{...form,verification_url:e.target.value}}))} placeholder="Official business website or other independent source"/></label>
                    <label>Owner review note<textarea rows={2} maxLength={500} value={form.review_note} onChange={e=>setScoutReviewForms(current=>({...current,[candidate.id]:{...form,review_note:e.target.value}}))} placeholder="What name and location did you independently verify?"/></label>
                    <div className="button-row"><button type="button" className="primary-button" disabled={loading} onClick={()=>void reviewScoutCandidate(candidate,'verified')}>Verify candidate</button><button type="button" className="secondary-button" disabled={loading} onClick={()=>void reviewScoutCandidate(candidate,'rejected')}>Reject</button></div>
                  </div>}
                  {myRole==='owner'&&candidate.review_status==='verified'&&!candidate.imported_business_id&&<button type="button" className="primary-button" disabled={loading} onClick={()=>void importScoutCandidate(candidate)}>Import verified business to CRM</button>}
                  {candidate.imported_business_id&&<span>Imported into CRM · {candidate.imported_business_id.slice(0,8)}</span>}
                </div>
                <span className="status-chip draft">{candidate.review_status}</span>
              </div>;
            })}</div>}
            <p className="form-hint"><a href={SCOUT_OSM_ATTRIBUTION_URL} target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL)</a>. Verified status requires a separate source URL and Owner note. CRM import creates only a business record; contacts and channel permissions remain absent until separately recorded.</p>
          </article>
          {(myRole==='owner'||myRole==='admin')&&<article className="privacy-review-panel">
            <div className="panel-heading"><div><div className="eyebrow">SCOUT · RUN HISTORY</div><h2>Research run history</h2><p className="panel-subtitle">Read-only record of prior Owner-triggered source runs. Opening this panel never starts a provider request or activates SCOUT.</p></div><span className="status-chip draft">{scoutRuns.length} RUNS</span></div>
            {scoutRuns.length===0
              ? <div className="empty-state"><b>No SCOUT runs recorded</b><span>Future runs will appear here after separately approved, Owner-triggered research. The current global pause remains in effect.</span></div>
              : <div className="detail-list">{scoutRuns.map(run=><div className="detail-list-row" key={run.id}>
                  <div>
                    <b>{run.adapter_id} · {new Date(run.requested_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</b>
                    <span>Source {run.source_id} · {run.candidate_count} candidates · {run.rejected_count} rejected · {run.response_bytes} response bytes{run.http_status!==null?' · HTTP '+run.http_status:''}</span>
                    {run.finished_at&&<span>Finished {new Date(run.finished_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</span>}
                    {run.error_code&&<span className="muted">Failure code: {run.error_code}</span>}
                  </div>
                  <span className={'status-chip '+(run.status==='succeeded'?'active':run.status==='failed'?'blocked':'draft')}>{run.status}</span>
                </div>)}</div>}
          </article>}
          {myRole==='owner'&&<article className="privacy-review-panel">
            <div className="panel-heading"><div><div className="eyebrow">CUSTOMER DATA GOVERNANCE</div><h2>Retention & deletion review</h2><p className="panel-subtitle">No automatic purge policy is active. Preview linked record counts before designing a lawful retention or anonymisation process.</p></div><span className="status-chip disabled">MANUAL REVIEW</span></div>
            <form className="registry-form" onSubmit={previewBusinessDeletion}>
              <label>CRM business record<select required disabled={loading} value={privacyBusinessId} onChange={e=>{setPrivacyBusinessId(e.target.value);setPrivacyPreview(null);}}><option value="">Select a business</option>{businesses.map(b=><option key={b.id} value={b.id}>{b.name} · {b.city||'Location not recorded'}</option>)}</select></label>
              <button className="secondary-button" disabled={loading||!privacyBusinessId}><ShieldCheck size={15}/> Preview linked records</button>
            </form>
            {privacyPreview&&<div className="privacy-preview-result">
              <b>{privacyPreview.business.name}</b>
              <div className="registry-meta">{Object.entries(privacyPreview.counts).map(([name,count])=><span key={name}>{name.replaceAll('_',' ')}: {count}</span>)}</div>
              <div className="safety-note"><ShieldCheck size={17}/><span><b>No data deleted.</b> This read-only preview does not authorise deletion. Protected proposal/deal records: {privacyPreview.protected_financial_records}. Anonymisation, legal retention and message redaction still need separate Owner review.</span></div>
              {privacyPreview.notes.map(note=><p className="form-hint" key={note}>{note}</p>)}
            </div>}
          </article>}
        </section>}

        {section==='Settings'&&myRole==='owner'&&<section className="panel data-panel">
          <div className="panel-heading"><div><div className="eyebrow">BUSINESS IDENTITY</div><h2>Agency profile</h2><p className="panel-subtitle">Owner-only agency profile. Saving edits resets any prior attestation. An evidence-backed Owner attestation records an accountable review; it is not third-party certification or mailbox/phone verification.</p></div><span className={'status-chip '+(agencyProfile?.identity_verified?'active':'disabled')}>{agencyProfile?.identity_verified?'OWNER ATTESTED':'ATTESTATION PENDING'}</span></div>
          <div className="safety-note"><ShieldCheck size={17}/><span><b>Brand:</b> Brandwala Digital Studio · <b>Founder:</b> Syed Hassan Ali · <b>Tagline:</b> Technology that moves your business forward.</span></div>
          <form className="registry-form" onSubmit={saveAgencyProfile}>
            <label>Agency display name<input required minLength={2} maxLength={100} value={agencyProfileForm.display_name} onChange={e=>setAgencyProfileForm({...agencyProfileForm,display_name:e.target.value})}/></label>
            <label>Registered legal name (exact wording)<input maxLength={150} value={agencyProfileForm.legal_name} onChange={e=>setAgencyProfileForm({...agencyProfileForm,legal_name:e.target.value})} placeholder="Enter exactly as shown on official registration / tax documents"/></label>
            <p className="form-hint">Leave blank if the agency is not formally registered or you do not have official evidence. Do not invent a legal name. Proposal drafting and approval stay locked until accurate legal identity evidence is available.</p>
            <div className="form-row">
              <label>Business email<input type="email" maxLength={254} value={agencyProfileForm.business_email} onChange={e=>setAgencyProfileForm({...agencyProfileForm,business_email:e.target.value})} placeholder="hello@example.com"/></label>
              <label>Business phone / WhatsApp<input maxLength={40} value={agencyProfileForm.business_phone} onChange={e=>setAgencyProfileForm({...agencyProfileForm,business_phone:e.target.value})} placeholder="+92..."/></label>
            </div>
            <label>Public website URL<input type="url" maxLength={500} value={agencyProfileForm.website_url} onChange={e=>setAgencyProfileForm({...agencyProfileForm,website_url:e.target.value})} placeholder="https://youragency.com"/></label>
            <p className="form-hint">Enter a legal name only when it matches official registration or tax documents; do not guess. Saving the profile does not verify identity, legal status or mailbox/phone ownership. Leave the website blank until its public domain is confirmed.</p>
            <button className="primary-button" disabled={loading}>Save agency profile</button>
          </form>
          {agencyProfile?.legal_name && agencyProfile.identity_verified!==1 && <form className="registry-form" onSubmit={attestAgencyIdentity}>
            <div><div className="eyebrow">OWNER IDENTITY REVIEW</div><h3>Record official evidence review</h3><p className="form-hint">Use a secure HTTPS reference to an official registration or tax document that supports the exact legal name above. The reference and your attestations are saved to the audit log.</p></div>
            <label>Official registration / tax evidence reference<input type="url" required maxLength={1000} value={agencyIdentityEvidenceRef} onChange={e=>setAgencyIdentityEvidenceRef(e.target.value)} placeholder="https://official-source.example/document"/></label>
            <label className="identity-check"><input type="checkbox" checked={agencyIdentityLegalNameConfirmed} onChange={e=>setAgencyIdentityLegalNameConfirmed(e.target.checked)}/><span>I opened the evidence and confirm the registered legal name matches the document exactly.</span></label>
            <label className="identity-check"><input type="checkbox" checked={agencyIdentityAuthorityConfirmed} onChange={e=>setAgencyIdentityAuthorityConfirmed(e.target.checked)}/><span>I am authorised to make this Owner attestation for the agency.</span></label>
            <button className="primary-button" disabled={loading||!agencyIdentityLegalNameConfirmed||!agencyIdentityAuthorityConfirmed}>Record Owner attestation</button>
          </form>}
          {agencyProfile?.identity_verified===1 && <div className="safety-note"><ShieldCheck size={17}/><span>Owner-attested evidence review is recorded. Editing the agency profile resets this status. This does not represent external certification or verify business email/phone ownership.</span></div>}
          <div className="panel-foot">Country: Pakistan · Timezone: Asia/Karachi · Last saved: {agencyProfile?.updated_at||'Not saved'}</div>
        </section>}

        {section==='Proposals'&&<section className="proposal-workspace">
          <article className="panel data-panel">
            <div className="panel-heading"><div><div className="eyebrow">OWNER-REVIEWED QUOTATIONS · PHASE 8</div><h2>Proposal desk</h2><p className="panel-subtitle">Draft only after a confirmed decision-maker explicitly requests a proposal. Internal approval does not send or share it.</p></div><span className="count-pill">{proposals.length} PROPOSALS</span></div>
            <div className="proposal-metrics">
              <div><span>DRAFTS</span><b>{proposals.filter(item=>item.status==='draft').length}</b></div>
              <div><span>OWNER APPROVED</span><b>{proposals.filter(item=>item.status==='approved').length}</b></div>
              <div><span>ELIGIBLE REQUESTS</span><b>{proposalRequests.length}</b></div>
              <div><span>ACTIVE PACKAGES</span><b>{proposalPackages.length}</b></div>
            </div>
            <div className="safety-note"><ShieldCheck size={17}/><span><b>No outbound:</b> proposal creation and internal approval never send email/WhatsApp, notify a customer or activate agents. Sharing must be handled separately after a customer explicitly requests the proposal.</span></div>
            {proposals.length===0?<div className="empty-state"><FileText size={28}/><b>No proposal drafts yet</b><span>First record a genuine discovery meeting and obtain an explicit proposal request. An active owner-approved service package is also required.</span></div>:<div className="proposal-list">{proposals.map(item=>{
              const snapshot=proposalSnapshot(item.scope_json);
              const taxEvidenceUrl=proposalTaxEvidenceRefs[item.id]??item.tax_evidence_ref;
              return <article className="proposal-card" key={item.id}>
                <div className="proposal-head"><div><div className="eyebrow">{item.business_name} · {item.package_name||'Package unavailable'}</div><h3>{item.proposal_title||'Untitled proposal'}</h3></div><span className={'status-chip '+(item.status==='approved'?'active':'draft')}>{item.status==='approved'?'OWNER APPROVED · INTERNAL':'DRAFT'}</span></div>
                <div className="proposal-meta"><b>{item.currency} {(item.total_minor/100).toLocaleString()}</b><span>{item.delivery_days_min??'—'}–{item.delivery_days_max??'—'} days</span><span>{item.valid_until?'Valid until '+item.valid_until:'No expiry set'}</span></div>
                <div className="proposal-columns"><div><b>Scope</b><ul>{(snapshot.scope||[]).map((entry,i)=><li key={i}>{entry}</li>)}</ul></div><div><b>Exclusions</b><ul>{(snapshot.exclusions||[]).map((entry,i)=><li key={i}>{entry}</li>)}</ul></div></div>
                <p className="proposal-note"><b>Payment terms:</b> {item.payment_terms}</p>
                <p className="proposal-note"><b>Tax treatment:</b> {item.tax_treatment_note}</p>
                {item.tax_evidence_ref&&<p className="proposal-note"><b>Tax evidence:</b> <a href={item.tax_evidence_ref} target="_blank" rel="noreferrer">Open reviewed source</a></p>}
                <p className="proposal-note"><b>Customer request evidence:</b> {item.customer_request_evidence}</p>
                {item.status==='approved'&&<p className="proposal-internal-label">Internal approval recorded. The owner attested that the linked tax source was reviewed for this scope. This proposal has not been sent or shown to the customer.</p>}
                {item.status==='draft'&&member?.role==='owner'&&(agencyProfile?.identity_verified!==1||!agencyProfile?.legal_name?.trim())&&<p className="form-hint">Internal approval is blocked until the Owner identity attestation is completed in Settings → Agency profile.</p>}
                {item.status==='draft'&&member?.role==='owner'&&<div className="proposal-approval">
                  <label className="proposal-approval-wide">Final tax-treatment note<textarea rows={3} maxLength={500} value={proposalTaxTreatmentNotes[item.id]??item.tax_treatment_note} onChange={e=>{setProposalTaxTreatmentNotes({...proposalTaxTreatmentNotes,[item.id]:e.target.value});setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:false});}}/></label>
                  <label className="proposal-approval-wide">Supporting tax evidence URL (HTTPS)<input type="url" maxLength={1000} value={taxEvidenceUrl} onChange={e=>{setProposalTaxEvidenceRefs({...proposalTaxEvidenceRefs,[item.id]:e.target.value});setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:false});}} placeholder="Official SRB source or qualified-adviser document link"/></label>
                  {taxEvidenceUrl.startsWith('https://')&&<a className="proposal-evidence-link" href={taxEvidenceUrl} target="_blank" rel="noopener noreferrer">Open source in a new tab to review</a>}
                  <label className="proposal-review-check"><input type="checkbox" checked={proposalTaxEvidenceReviewed[item.id]===true} onChange={e=>setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:e.target.checked})}/><span>I opened and reviewed this source, and confirmed it applies to this exact service scope, supply period and provider. The app does not determine tax classification or rates.</span></label>
                  <label className="proposal-approval-wide">Owner approval note<input value={proposalApprovalNotes[item.id]||''} onChange={e=>setProposalApprovalNotes({...proposalApprovalNotes,[item.id]:e.target.value})} placeholder="Confirm scope, price, capacity and delivery"/></label>
                  <button className="secondary-button" disabled={loading||agencyProfile?.identity_verified!==1||!agencyProfile?.legal_name?.trim()||!proposalTaxEvidenceReviewed[item.id]||!taxEvidenceUrl.startsWith('https://')||(proposalTaxTreatmentNotes[item.id]??item.tax_treatment_note).trim().length<30||(proposalApprovalNotes[item.id]||'').trim().length<10} onClick={()=>void approveProposal(item.id,item.tax_treatment_note,item.tax_evidence_ref||'')}>Approve internally</button>
                </div>}
                {item.approval_note&&<p className="form-hint">Approval note: {item.approval_note}</p>}
              </article>;
            })}</div>}
          </article>
          {member?.role==='owner'&&<article className="panel data-panel">
            <div className="panel-heading"><div><div className="eyebrow">PREPARE A QUOTATION</div><h2>New proposal draft</h2><p className="panel-subtitle">Only explicit customer requests and active packages are eligible. All saved drafts remain internal.</p></div></div>
            {agencyProfile?.identity_verified!==1||!agencyProfile?.legal_name?.trim()?<div className="proposal-gates"><div><span className="status-chip disabled">WAITING FOR AGENCY IDENTITY ATTESTATION</span><b>Owner identity review required</b><p>Open Settings → Agency profile and record the evidence-backed Owner attestation before preparing proposal drafts or approving them internally.</p><button type="button" className="secondary-button" onClick={()=>setSection('Settings')}>Open agency profile settings</button></div></div>:proposalRequests.length===0||proposalPackages.length===0?<div className="proposal-gates">
              {proposalRequests.length===0&&<div><span className="status-chip disabled">WAITING FOR CUSTOMER REQUEST</span><b>No qualifying discovery record</b><p>Record a real meeting in the business profile, confirm the decision-maker and save the customer's explicit request for a proposal.</p><button type="button" className="secondary-button" onClick={()=>setSection('Leads & CRM')}>Open Leads &amp; CRM</button></div>}
              {proposalPackages.length===0&&<div><span className="status-chip disabled">WAITING FOR PACKAGE APPROVAL</span><b>No active service packages</b><p>Activate the service and publish a priced package only after the scope, delivery capacity, pricing and tax treatment are confirmed.</p><button type="button" className="secondary-button" onClick={()=>setSection('Services')}>Open Services</button></div>}
            </div>:<form className="proposal-form" onSubmit={saveProposal}>
              <label>Customer request<select required value={proposalForm.discovery_record_id} onChange={e=>setProposalForm({...proposalForm,discovery_record_id:e.target.value,proposal_title:''})}><option value="">Select confirmed request</option>{proposalRequests.map(item=><option key={item.discovery_record_id} value={item.discovery_record_id}>{item.business_name} · {item.interaction_date}</option>)}</select></label>
              <label>Active service package<select required value={proposalForm.service_package_id} onChange={e=>selectProposalPackage(e.target.value)}><option value="">Select active package</option>{proposalPackages.map(item=><option key={item.service_package_id} value={item.service_package_id}>{item.service_name} · {item.name} · {item.currency} {(item.price_minor/100).toLocaleString()}</option>)}</select></label>
              <label>Proposal title<input required minLength={3} maxLength={160} value={proposalForm.proposal_title} onChange={e=>setProposalForm({...proposalForm,proposal_title:e.target.value})}/></label>
              <div className="form-row"><label>Valid until (optional)<input type="date" min={karachiToday()} value={proposalForm.valid_until} onChange={e=>setProposalForm({...proposalForm,valid_until:e.target.value})}/></label><label>Payment terms<input required minLength={8} maxLength={500} value={proposalForm.payment_terms} onChange={e=>setProposalForm({...proposalForm,payment_terms:e.target.value})} placeholder="Write only owner-confirmed terms"/></label></div>
              <label>Included deliverables (up to 20 items, 2–240 characters each)<textarea required rows={4} maxLength={4819} value={proposalForm.scope_items} onChange={e=>setProposalForm({...proposalForm,scope_items:e.target.value})} placeholder="One scope item per line"/></label>
              <label>Exclusions (up to 30 items, 2–240 characters each)<textarea required rows={3} maxLength={7229} value={proposalForm.exclusions} onChange={e=>setProposalForm({...proposalForm,exclusions:e.target.value})} placeholder="One exclusion per line"/></label>
              <label>Assumptions (up to 20 items, 2–240 characters each)<textarea rows={3} maxLength={4819} value={proposalForm.assumptions} onChange={e=>setProposalForm({...proposalForm,assumptions:e.target.value})} placeholder="Client-supplied content, revision assumptions, access etc."/></label>
              <label>Tax treatment note <textarea required minLength={8} maxLength={500} rows={2} value={proposalForm.tax_treatment_note} onChange={e=>setProposalForm({...proposalForm,tax_treatment_note:e.target.value})}/></label>
              <p className="form-hint">The proposal price is copied from the active package. No tax rate is guessed or automatically added. Owner approval is still required, and approval is internal only.</p>
              <button className="primary-button" disabled={loading||!proposalForm.discovery_record_id||!proposalForm.service_package_id}>Save internal proposal draft</button>
            </form>}
          </article>}
        </section>}

        {section==='Services'&&<section className="panel data-panel">
          <div className="panel-heading">
            <div><div className="eyebrow">WHAT YOUR AGENCY SELLS</div><h2>Service catalog</h2><p className="panel-subtitle">Packages remain drafts until an owner approves them for quoting.</p></div>
            {canManage&&<button className="primary-button" onClick={()=>setShowService(true)}><Plus size={16}/> Add service</button>}
          </div>
          {services.length===0
            ? <div className="empty-state"><BriefcaseBusiness size={27}/><b>No services yet</b><span>Owner/Admin can add a service here. It stays a draft until the Owner approves it for use.</span></div>
            : <div className="service-grid">{services.map(s=><article className="service-card" key={s.id}>
                <div className="service-top"><span className="service-icon"><BriefcaseBusiness size={17}/></span><span className={'status-chip '+s.status}>{s.status}</span></div>
                <h3>{s.name}</h3><p>{s.description}</p><span className="service-category">{s.category}</span>
                <div className="service-card-actions"><button className="secondary-button" onClick={()=>void openServicePackages(s)}>Manage packages ({packageMap[s.id]?.length||0})</button>{member?.role==='owner'&&<select aria-label="Service status" value={s.status} onChange={e=>void updateServiceStatus(s,e.target.value)}><option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option></select>}</div>
              </article>)}</div>}
        </section>}

        {section==='Team'&&canManageTeam&&<section className="panel data-panel"><div className="panel-heading"><div><div className="eyebrow">WORKSPACE ACCESS</div><h2>Team members</h2><p className="panel-subtitle">Cloudflare Access verifies identity; this list controls app permissions.</p></div><button className="primary-button" onClick={()=>setShowMember(true)}><Plus size={16}/> Add member</button></div><div className="table-scroll"><table className="data-table"><thead><tr><th>MEMBER</th><th>ROLE</th><th>STATUS</th><th>ACCESS</th></tr></thead><tbody>{team.map(t=><tr key={t.id}><td><b>{t.display_name}</b><span>{t.email}</span></td><td>{t.role}</td><td><span className={'status-chip '+t.status}>{t.status}</span></td><td>{t.role==='owner'?<span className="muted">Protected</span>:<button className="text-button" onClick={()=>void updateMember(t.id,t.status==='active'?'disabled':'active')}>{t.status==='active'?'Disable':'Activate'}</button>}</td></tr>)}</tbody></table></div><div className="panel-foot access-note"><ShieldCheck size={15}/> New members must also be included in the Worker's Cloudflare Access allow policy.</div></section>}

        {!['Overview','Project Status','Leads & CRM','Services','Team','AI Agents','Conversations','Proposals','Follow-ups','Analytics','Demo Lab','Compliance','Settings'].includes(section)&&<section className="panel empty-state future-panel"><Bot size={30}/><h2>{section} module</h2><p>This module is scheduled for a later roadmap phase. It is not running in the background.</p><span className="status-chip draft">NOT ACTIVE</span></section>}

        <footer><span><Command size={14}/> BRANDWALA DIGITAL STUDIO</span><span>FREE-FIRST · ACCESS-PROTECTED · HUMAN-SUPERVISED</span><span>SALES HQ · PHASE 2</span></footer>
      </div>
    </section>


    {showImport&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowImport(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="csv-import-title" onClick={e=>e.stopPropagation()}>
      <div className="modal-heading"><div><div className="eyebrow">MANUAL LEAD INTAKE · OWNER / ADMIN</div><h2 id="csv-import-title">Import businesses from CSV</h2><p className="panel-subtitle">No discovery automation or customer outreach is triggered.</p></div><button className="icon-button" onClick={()=>setShowImport(false)} aria-label="Close"><X size={17}/></button></div>
      <form className="stack-form" onSubmit={submitCsvImport}>
        <a className="secondary-button" href={`data:text/csv;charset=utf-8,${encodeURIComponent(BUSINESS_CSV_TEMPLATE)}`} download="brandwala-business-import-template.csv">Download CSV template</a>
        <p className="form-hint">Fill the template with 1–15 business rows. The source_url column stores a reference for later Owner review; it does not grant contact permission.</p>
        <label>CSV file<input type="file" accept=".csv,text/csv" onChange={e=>void chooseImportFile(e.currentTarget.files?.[0]||null)}/></label>
        {importFileName&&<p className="form-hint">Selected: {importFileName} · {importPreview?.totalRows||0} data rows</p>}
        <label>Source description<input maxLength={240} value={importSourceDescription} onChange={e=>setImportSourceDescription(e.target.value)} placeholder="Owner-provided business list"/></label>
        {importPreview&&<div className="csv-preview"><b>{importPreview.totalRows} rows detected</b><span>Rows with missing or invalid fields and duplicate businesses will be skipped and counted in the result.</span><span>Required columns: name, industry.</span><span>Optional: city, website_url, country_code, business_email, business_phone, source_url.</span></div>}
        {importError&&<div className="form-error">{importError}</div>}
        <p className="form-hint">Maximum 15 rows per batch and 64 KB per file. Imported contacts retain unknown permission status. A public email or phone is not consent.</p>
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowImport(false)}>Cancel</button><button className="primary-button" disabled={loading||!importPreview||importPreview.totalRows===0}>{loading?'Importing…':'Import CSV'}</button></div>
      </form>
    </section></div>}

    {showBusiness&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowBusiness(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="business-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">NEW CRM RECORD</div><h2 id="business-title">Add a business</h2></div><button className="icon-button" onClick={()=>setShowBusiness(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveBusiness} className="stack-form"><label>Business name<input required minLength={2} maxLength={120} value={businessForm.name} onChange={e=>setBusinessForm({...businessForm,name:e.target.value})}/></label><label>Website (optional)<input maxLength={500} value={businessForm.website_url} onChange={e=>setBusinessForm({...businessForm,website_url:e.target.value})} placeholder="https://example.com"/></label><p className="form-hint">Leave blank if the website is unknown or not verified. Do not guess a URL; a blank field does not prove the business has no website.</p><div className="form-row"><label>Industry<input required minLength={2} maxLength={80} value={businessForm.industry} onChange={e=>setBusinessForm({...businessForm,industry:e.target.value})}/></label><label>City<input maxLength={100} value={businessForm.city} onChange={e=>setBusinessForm({...businessForm,city:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowBusiness(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Save business'}</button></div></form></section></div>}

    {showMember&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowMember(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="member-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">TEAM ACCESS</div><h2 id="member-title">Add a member</h2></div><button className="icon-button" onClick={()=>setShowMember(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveMember} className="stack-form"><label>Full name<input required value={memberForm.display_name} onChange={e=>setMemberForm({...memberForm,display_name:e.target.value})}/></label><label>Email<input type="email" required value={memberForm.email} onChange={e=>setMemberForm({...memberForm,email:e.target.value})}/></label><label>Role<select value={memberForm.role} onChange={e=>setMemberForm({...memberForm,role:e.target.value})}><option value="operator">Operator</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label><p className="form-hint">After saving, include this exact email in the Cloudflare Access allow policy.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowMember(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Add member'}</button></div></form></section></div>}



    {selectedService&&<div className="modal-backdrop" role="presentation" onClick={()=>setSelectedService(null)}>
      <section className="modal-card package-modal" role="dialog" aria-modal="true" aria-labelledby="package-modal-title" onClick={e=>e.stopPropagation()}>
        <div className="modal-heading"><div><div className="eyebrow">SERVICE PACKAGES · INTERNAL</div><h2 id="package-modal-title">{selectedService.name} packages</h2><p className="panel-subtitle">Service status: {selectedService.status}. Packages are draft-first.</p></div><button className="icon-button" onClick={()=>setSelectedService(null)} aria-label="Close"><X size={17}/></button></div>
        {(!packageMap[selectedService.id]||packageMap[selectedService.id].length===0)?<div className="empty-state"><BriefcaseBusiness size={25}/><b>No packages yet</b><span>Create a draft package with its included scope and delivery window. Exclusions and assumptions are reviewed during proposal preparation.</span></div>:<div className="package-list">{packageMap[selectedService.id].map(pkg=><article className="package-card" key={pkg.id}><div className="package-head"><div><b>{pkg.name}</b><span>{pkg.currency} {(pkg.price_minor/100).toLocaleString()}</span></div><span className={'status-chip '+pkg.status}>{pkg.status}</span></div><p>{pkg.description}</p><ul>{(JSON.parse(pkg.scope_json||'[]') as string[]).map((x,i)=><li key={i}>{x}</li>)}</ul><div className="package-foot"><span>Delivery: {pkg.delivery_days_min??'—'}–{pkg.delivery_days_max??'—'} days</span>{member?.role==='owner'&&<select aria-label="Package status" value={pkg.status} onChange={e=>void updatePackageStatus(pkg,e.target.value)}><option value="draft">Draft</option><option value="active">Publish</option><option value="archived">Archive</option></select>}</div></article>)}</div>}
        {(member?.role==='owner'||member?.role==='admin')&&<form className="detail-form" onSubmit={saveServicePackage}>
          <b>Create a package</b>
          <div className="form-row"><label>Package name<input required minLength={2} maxLength={100} value={packageForm.name} onChange={e=>setPackageForm({...packageForm,name:e.target.value})}/></label><label>Price (PKR)<input required type="number" min="0" max="90071992547409.9" step="0.01" value={packageForm.price} onChange={e=>setPackageForm({...packageForm,price:e.target.value})}/></label></div>
          <label>Description<input maxLength={1500} value={packageForm.description} onChange={e=>setPackageForm({...packageForm,description:e.target.value})}/></label>
          <label>Included scope (up to 30 items, 200 characters each)<textarea maxLength={6029} value={packageForm.scope} onChange={e=>setPackageForm({...packageForm,scope:e.target.value})} placeholder={'Responsive website\nDigital menu\nContact / location section'}/></label>
          <div className="form-row"><label>Delivery days minimum<input type="number" min="0" max="9007199254740991" step="1" value={packageForm.deliveryMin} onChange={e=>setPackageForm({...packageForm,deliveryMin:e.target.value})}/></label><label>Delivery days maximum<input type="number" min="0" max="9007199254740991" step="1" value={packageForm.deliveryMax} onChange={e=>setPackageForm({...packageForm,deliveryMax:e.target.value})}/></label></div>
          <p className="form-hint">New packages are saved as drafts. Only an owner can publish a package, and its service must be active.</p>
          <button className="primary-button" disabled={loading}><Plus size={15}/> Save package draft</button>
        </form>}
      </section>
    </div>}

    {businessDetail&&<div className="modal-backdrop" role="presentation" onClick={()=>setBusinessDetail(null)}>
      <section className="modal-card detail-modal" role="dialog" aria-modal="true" aria-labelledby="business-detail-title" onClick={e=>e.stopPropagation()}>
        <div className="modal-heading">
          <div><div className="eyebrow">BUSINESS PROFILE · RESEARCH RECORD</div><h2 id="business-detail-title">{businessDetail.business.name}</h2><p className="panel-subtitle">{businessDetail.business.industry} · {businessDetail.business.city||'Location not set'} · {businessDetail.business.domain||'Website not recorded'}</p></div>
          <div className="field-visit-actions">
            <button type="button" className="secondary-button" onClick={()=>window.print()}>Print field visit card</button>
            <button className="icon-button" onClick={()=>setBusinessDetail(null)} aria-label="Close"><X size={17}/></button>
          </div>
        </div>
        {(() => {
          const latestInspection = selectLatestFieldVisitInspection(
            businessDetail.sources.map(source => ({
              status: source.status,
              inspection: parseLensInspection(source.latest_lens_inspection_json),
            })),
          );
          const card = buildFieldVisitCard({business:businessDetail.business,inspection:latestInspection});
          return <section id="field-visit-card-print" className="field-visit-card-print" aria-label="Printable internal field visit card">
            <div className="field-card-brand">BRANDWALA DIGITAL STUDIO · INTERNAL USE</div>
            <h1>First-visit conversation card</h1>
            <div className="field-card-business">
              <h2>{card.business_name}</h2>
              <p>{card.industry} · {card.location}</p>
              <p>{card.website}</p>
            </div>
            <h3>Saved public-page observations</h3>
            {card.page_observations.length ? <ul>{card.page_observations.map((item,index)=><li key={index}>{item}</li>)}</ul> : <p>No saved LENS page snapshot. Start with open questions; do not assume a website gap.</p>}
            <h3>Respectful opening</h3>
            <p>{card.conversation_opening}</p>
            <h3>Discovery questions</h3>
            <ol>{card.discovery_questions.map((item,index)=><li key={index}>{item}</li>)}</ol>
            <h3>Notes from the conversation</h3>
            {card.visit_notes.map((item,index)=><div className="field-card-note" key={index}><b>{item}</b><span/></div>)}
            <h3>Boundaries</h3>
            <ul>{card.safeguards.map((item,index)=><li key={index}>{item}</li>)}</ul>
            <p className="field-card-footer">Prepared from saved CRM facts only. Record customer statements separately after the conversation.</p>
          </section>;
        })()}
        <div className="detail-summary">
          <div><span>PIPELINE</span><b>{businessDetail.business.pipeline_stage}</b></div>
          <div><span>PRIORITY</span><b>{businessDetail.business.priority}</b></div>
          <div><span>LATEST SCORE</span><b>{businessDetail.latest_score?businessDetail.latest_score.score+'/100':'Not scored'}</b></div>
        </div>
        {businessDetail.latest_score&&<p className="detail-explanation">{businessDetail.latest_score.explanation}</p>}
        <div className="detail-section">
          <div className="detail-section-heading"><h3>Contacts</h3><span>{businessDetail.contacts.length} records</span></div>
          {businessDetail.contacts.length===0?<p className="muted">No contact records yet.</p>:<div className="detail-list">{businessDetail.contacts.map(c=><div className="detail-list-row" key={c.id}><div><b>{c.display_name||'Business contact'}</b><span>{[c.role_title,c.business_email,c.business_phone].filter(Boolean).join(' · ')}</span>{c.public_source_url&&<a href={c.public_source_url} target="_blank" rel="noreferrer">Contact source</a>}</div><span className="status-chip draft">PERMISSION NOT IMPLIED</span></div>)}</div>}
          {member?.role==='owner'&&businessDetail.contacts.length>0&&<form className="detail-form" onSubmit={recordContactSuppression}>
            <b>Record a channel opt-out / suppression</b>
            <p className="form-hint">Owner-only. This blocks ECHO drafts for the selected contact and exact channel. Use a dated record ID or internal evidence reference, never a raw email address or phone number.</p>
            <label>Contact<select required value={suppressionForm.contact_id} onChange={e=>setSuppressionForm({...suppressionForm,contact_id:e.target.value})}><option value="">Select contact</option>{businessDetail.contacts.map(c=><option value={c.id} key={c.id}>{c.display_name||c.business_email||c.business_phone||c.id}</option>)}</select></label>
            <div className="form-row">
              <label>Channel<select value={suppressionForm.channel} onChange={e=>setSuppressionForm({...suppressionForm,channel:e.target.value})}><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="phone">Phone</option><option value="website_chat">Website chat</option></select></label>
              <label>Reason<select value={suppressionForm.reason} onChange={e=>setSuppressionForm({...suppressionForm,reason:e.target.value})}><option value="customer_opt_out">Customer opt-out</option><option value="legal_request">Legal request</option><option value="owner_risk_hold">Owner risk hold</option><option value="other">Other</option></select></label>
            </div>
            <label>Evidence reference<input required minLength={8} maxLength={200} value={suppressionForm.evidence_ref} onChange={e=>setSuppressionForm({...suppressionForm,evidence_ref:e.target.value})} placeholder="Inbound message ID / dated request / case reference"/></label>
            <button className="secondary-button" disabled={loading||!suppressionForm.contact_id||!suppressionForm.evidence_ref.trim()}>Record opt-out / block this channel</button>
          </form>}
          <form className="detail-form" onSubmit={saveContact}>
            <b>Add a business contact</b>
            <div className="form-row"><label>Name<input value={contactForm.display_name} onChange={e=>setContactForm({...contactForm,display_name:e.target.value})} placeholder="Contact name"/></label><label>Role<input value={contactForm.role_title} onChange={e=>setContactForm({...contactForm,role_title:e.target.value})} placeholder="Owner / Manager"/></label></div>
            <div className="form-row"><label>Business email<input type="email" value={contactForm.business_email} onChange={e=>setContactForm({...contactForm,business_email:e.target.value})} placeholder="hello@example.com"/></label><label>Business phone<input value={contactForm.business_phone} onChange={e=>setContactForm({...contactForm,business_phone:e.target.value})} placeholder="+92..."/></label></div>
            <label>Public source URL<input value={contactForm.public_source_url} onChange={e=>setContactForm({...contactForm,public_source_url:e.target.value})} placeholder="https://official-site.example/contact"/></label>
            <button className="secondary-button" disabled={loading}>Save contact (no message sent)</button>
          </form>
        </div>
        <div className="detail-section">
          <div className="detail-section-heading"><h3>Recorded permissions</h3><span>{businessDetail.permissions.length} records</span></div>
          {businessDetail.permissions.length===0?<p className="muted">No permission evidence recorded.</p>:<div className="detail-list">{businessDetail.permissions.map(p=><div className="detail-list-row" key={p.id}><div><b>{p.channel} · {p.purpose}</b><span>{p.evidence_ref}</span><span>{p.status}{p.revoked_at?' · withdrawn':''}{p.expires_at?' · expires '+p.expires_at:''}</span></div>{p.status==='granted'&&!p.revoked_at&&(member?.role==='owner'||member?.role==='admin')&&<button className="text-button" onClick={()=>void withdrawPermission(p.contact_id,p.id)}>Withdraw</button>}</div>)}</div>}
        </div>
        <div className="detail-section">
          <div className="detail-section-heading"><h3>LENS · Research evidence</h3><span>{businessDetail.sources.length} records</span></div>
          <p className="form-hint">Owner-triggered one-page inspection is available only for a permitted public page whose exact HTTPS host has been approved for manual research in Source Registry. LENS never crawls links, creates leads or contacts customers.</p>
          {businessDetail.sources.length===0?<p className="muted">No source evidence recorded.</p>:<div className="detail-list">{businessDetail.sources.map(s=>{
            const inspection=parseLensInspection(s.latest_lens_inspection_json);
            return <div className="detail-list-row" key={s.id}><div>
              <b>{s.source_name}</b><a href={s.source_url} target="_blank" rel="noreferrer">{s.source_url}</a>
              <span>{s.collection_method} · {s.evidence_summary||'No owner-reviewed summary'}</span>
              {inspection&&<div className="detail-section">
                <b>Latest one-page LENS snapshot · HTTP {inspection.http_status}</b>
                <small>Inspected {new Date(inspection.fetched_at).toLocaleString()} · {inspection.page_bytes.toLocaleString()} bytes</small>
                <span><b>Title:</b> {inspection.title||'Not found'}</span>
                <span><b>Description:</b> {inspection.description||'Not found'}</span>
                {inspection.headings.length>0&&<span><b>Headings:</b> {inspection.headings.join(' · ')}</span>}
                <span>Mobile viewport: {inspection.has_mobile_viewport?'present':'not found'} · Structured data: {inspection.has_structured_data?'present':'not found'} · Contact link: {inspection.has_contact_link?'present':'not found'} · WhatsApp: {inspection.has_whatsapp_link?'present':'not found'}</span>
                {inspection.has_open_graph?<span>Open Graph: {Object.values(inspection.has_open_graph).filter(Boolean).length}/3 tags · H1 headings: {inspection.h1_count??'not measured'}</span>:<span>Open Graph and H1 counts: not measured in this older snapshot; inspect again for the expanded checklist.</span>}
                {inspection.image_count!==undefined&&inspection.images_without_alt!==undefined?<span>Images: {inspection.image_count} total · {inspection.images_without_alt} missing alt text</span>:<span>Image alt-text metrics: not measured in this older snapshot.</span>}
                {inspection.social_platforms.length>0&&<span>Social links: {inspection.social_platforms.join(', ')}</span>}
                {inspection.canonical_url&&<a href={inspection.canonical_url} target="_blank" rel="noreferrer">Canonical URL</a>}
                {(inspection.observations||[]).length>0&&<div className="form-hint"><b>Website observations to review</b><ul>{(inspection.observations||[]).map((item,index)=><li key={index}>{item}</li>)}</ul><small>These are page-level checks, not a search ranking or guaranteed sales assessment.</small></div>}
                {member?.role==='owner'&&<button type="button" className="secondary-button" disabled={loading} onClick={()=>void generateLensReviewBrief(s.id)}>Generate internal service-review brief</button>}
                {(()=>{const brief=lensReviewBriefs[s.id]||parseLensReviewBrief(s.latest_lens_review_brief_json);return brief?<div className="detail-section">
                  <b>Internal service-review brief · {brief.findings.length} findings</b>
                  <small>Generated {new Date(brief.generated_at).toLocaleString()} · Based on inspection {new Date(brief.inspected_at).toLocaleString()}</small>
                  {brief.findings.length===0?<span>No listed markup gaps were detected in this snapshot. This does not establish that the website has no issues.</span>:<ul>{brief.findings.map((finding,index)=><li key={finding.code+index}><b>{finding.observation}</b><span>{finding.validation_question}</span><small>Discussion area: {finding.discussion_area.replaceAll('_',' ')}</small></li>)}</ul>}
                  <b>Owner review questions</b><ul>{brief.review_questions.map((question,index)=><li key={index}>{question}</li>)}</ul>
                  <small>{brief.safeguards.join(' ')}</small>
                </div>:null;})()}
              </div>}
              {s.review_note&&<small>Owner review: {s.review_note}</small>}{s.reviewed_at&&<small>Reviewed {new Date(s.reviewed_at).toLocaleString()}</small>}
              {member?.role==='owner'&&<div className="source-review-controls">
                {s.collection_method==='permitted_public_page'&&s.status!=='rejected'&&<><button type="button" className="secondary-button" disabled={loading||!hasApprovedLensRegistryMatch(s,registrySources)} onClick={()=>void inspectBusinessSource(s.id)}>Inspect one public page</button>{!hasApprovedLensRegistryMatch(s,registrySources)&&<small>Approve this exact HTTPS host in Source Registry as an official website with manual research access, a Terms URL and automation OFF before inspection.</small>}</>}
                <label>Evidence summary to verify<textarea rows={2} maxLength={2000} value={sourceEvidenceDrafts[s.id]??s.evidence_summary??''} onChange={e=>setSourceEvidenceDrafts({...sourceEvidenceDrafts,[s.id]:e.target.value})} placeholder="Record the specific observable fact supported by this page."/></label>
                <label>Owner review note<textarea rows={2} value={sourceReviewNotes[s.id]||''} onChange={e=>setSourceReviewNotes({...sourceReviewNotes,[s.id]:e.target.value})} placeholder="What did you check and what does the evidence support?"/></label>
                <div className="button-row"><button type="button" className="secondary-button" disabled={loading||s.status==='verified'} onClick={()=>void reviewSource(s.id,'verified')}>Mark verified</button><button type="button" className="text-button" disabled={loading||s.status==='rejected'} onClick={()=>void reviewSource(s.id,'rejected')}>Reject source</button></div>
              </div>}
            </div><span className="status-chip draft">{s.status}</span></div>;
          })}</div>}
          <form className="detail-form" onSubmit={saveSource}>
            <b>Add a research source</b>
            <label>Source name<input required value={sourceForm.source_name} onChange={e=>setSourceForm({...sourceForm,source_name:e.target.value})}/></label>
            <label>Source URL<input type="url" required value={sourceForm.source_url} onChange={e=>setSourceForm({...sourceForm,source_url:e.target.value})} placeholder="https://..."/></label>
            <div className="form-row"><label>Collection method<select value={sourceForm.collection_method} onChange={e=>setSourceForm({...sourceForm,collection_method:e.target.value})}><option value="manual">Manual research</option><option value="owner_provided">Owner provided</option><option value="permitted_public_page">Permitted public page</option><option value="referral">Referral</option></select></label><label>Evidence summary<input value={sourceForm.evidence_summary} onChange={e=>setSourceForm({...sourceForm,evidence_summary:e.target.value})} placeholder="Observable fact / issue"/></label></div>
            <button className="secondary-button" disabled={loading}>Save source as unverified</button>
          </form>
        </div>
        {['owner','admin','operator'].includes(member?.role||'')&&<div className="detail-section field-visit-log-section">
          <div className="detail-section-heading"><h3>Field visit history</h3><span>{(businessDetail.field_visits||[]).length} visit records</span></div>
          <p className="form-hint">Log a real visit attempt or its outcome. A completed conversation is not automatically a customer discovery record. Do not enter private contact details here.</p>
          {(businessDetail.field_visits||[]).length===0?<p className="muted">No field visit outcomes recorded.</p>:<div className="discovery-list">{(businessDetail.field_visits||[]).map(visit=><article className="discovery-card" key={visit.id}>
            <div className="discovery-card-head"><b>{visit.visit_date} · {visit.outcome.replaceAll('_',' ')}</b><span className="status-chip draft">VISIT LOG</span></div>
            {visit.notes&&<div className="discovery-copy"><b>Factual note</b><p>{visit.notes}</p></div>}
            <div className="discovery-copy"><b>Next step</b><p>{visit.next_step}</p></div>
            <small>Recorded {visit.created_at}</small>
          </article>)}</div>}
          <form className="detail-form field-visit-log-form" onSubmit={saveFieldVisit}>
            <b>Record a visit outcome</b>
            <div className="form-row">
              <label>Visit date<input type="date" required max={discoveryToday} value={fieldVisitForm.visit_date} onChange={e=>setFieldVisitForm({...fieldVisitForm,visit_date:e.target.value})}/></label>
              <label>Outcome<select value={fieldVisitForm.outcome} onChange={e=>setFieldVisitForm({...fieldVisitForm,outcome:e.target.value})}>
                <option value="owner_unavailable">Owner / manager unavailable</option>
                <option value="asked_to_return">Asked to return another time</option>
                <option value="not_interested">Not interested</option>
                <option value="conversation_completed">Conversation completed</option>
                <option value="visit_not_completed">Visit not completed</option>
              </select></label>
            </div>
            <label>Brief factual note<textarea rows={2} maxLength={1200} value={fieldVisitForm.notes} onChange={e=>setFieldVisitForm({...fieldVisitForm,notes:e.target.value})} placeholder="What objectively happened? Avoid names, phone numbers or private details."/></label>
            <label>Next step<textarea rows={2} required minLength={3} maxLength={400} value={fieldVisitForm.next_step} onChange={e=>setFieldVisitForm({...fieldVisitForm,next_step:e.target.value})} placeholder="e.g. Return next week / close politely / record separate discovery facts"/></label>
            <p className="form-hint">This saves only a visit outcome and audit record. It does not create a discovery, score, task, proposal or contact permission, and it never sends a message. Record customer-confirmed needs in Customer discovery and any explicit channel permission in the separate permission form.</p>
            <button className="secondary-button" disabled={loading}>Save field visit outcome</button>
          </form>
        </div>}
        <div className="detail-section discovery-section">
          <div className="detail-section-heading"><h3>Customer discovery</h3><span>{businessDetail.discoveries.length} meeting records</span></div>
          <p className="form-hint">Use this form only after a real conversation with an owner, manager or authorized representative. A visit attempt, an unavailable owner or a request to return belongs in Field visit history and is not customer discovery. Record only what the representative actually confirmed; do not turn directory assumptions into customer facts.</p>
          {businessDetail.discoveries.length===0?<p className="muted">No customer discovery meeting has been recorded yet.</p>:<div className="discovery-list">{businessDetail.discoveries.map(record=><article className="discovery-card" key={record.id}>
            <div className="discovery-card-head"><b>{record.interaction_date} · {record.interaction_type.replaceAll('_',' ')}</b><span className={'status-chip '+(record.interest_level==='high'?'active':'draft')}>{record.interest_level.replaceAll('_',' ')}</span></div>
            <div className="discovery-tags"><span>Decision-maker: {record.decision_maker_status.replaceAll('_',' ')}</span><span>{record.proposal_requested?'Proposal requested':'No proposal request recorded'}</span>{record.follow_up_on&&<span>Follow-up: {record.follow_up_on}</span>}</div>
            <div className="discovery-copy"><b>Confirmed need</b><p>{record.confirmed_need}</p></div>
            {record.existing_digital_setup&&<div className="discovery-copy"><b>Current digital setup</b><p>{record.existing_digital_setup}</p></div>}
            {record.requested_scope&&<div className="discovery-copy"><b>Requested scope</b><p>{record.requested_scope}</p></div>}
            {record.timeline&&<div className="discovery-copy"><b>Timeline</b><p>{record.timeline}</p></div>}
            {record.budget_context&&<div className="discovery-copy"><b>Budget context</b><p>{record.budget_context}</p></div>}
            {record.proposal_requested===1&&<div className="discovery-copy"><b>Proposal request evidence</b><p>{record.proposal_request_evidence}</p></div>}
            <div className="discovery-copy"><b>Next step</b><p>{record.next_step}</p></div>
          </article>)}</div>}
          {['owner','admin','operator'].includes(member?.role||'')&&<form className="detail-form discovery-form" onSubmit={saveDiscovery}>
            <b>Record a completed customer conversation</b>
            <div className="form-row">
              <label>Interaction date<input type="date" required max={discoveryToday} value={discoveryForm.interaction_date} onChange={e=>setDiscoveryForm({...discoveryForm,interaction_date:e.target.value,follow_up_on:e.target.value&&discoveryForm.follow_up_on<e.target.value?'':discoveryForm.follow_up_on})}/></label>
              <label>Interaction type<select value={discoveryForm.interaction_type} onChange={e=>setDiscoveryForm({...discoveryForm,interaction_type:e.target.value})}><option value="in_person">In-person meeting</option><option value="inbound">Inbound enquiry</option><option value="referral">Referral introduction</option><option value="video_meeting">Video meeting</option><option value="phone_call">Phone conversation</option></select></label>
            </div>
            <div className="form-row">
              <label>Decision-maker status<select value={discoveryForm.decision_maker_status} onChange={e=>setDiscoveryForm({...discoveryForm,decision_maker_status:e.target.value,proposal_requested:e.target.value==='confirmed'?discoveryForm.proposal_requested:false,proposal_request_evidence:e.target.value==='confirmed'?discoveryForm.proposal_request_evidence:''})}><option value="unknown">Not confirmed</option><option value="confirmed">Decision-maker confirmed</option><option value="not_decision_maker">Not the decision-maker</option></select></label>
              <label>Interest level<select value={discoveryForm.interest_level} onChange={e=>setDiscoveryForm({...discoveryForm,interest_level:e.target.value})}><option value="unclear">Unclear</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="not_interested">Not interested</option></select></label>
            </div>
            <label>Current website, social pages or digital menu<textarea rows={2} maxLength={1200} value={discoveryForm.existing_digital_setup} onChange={e=>setDiscoveryForm({...discoveryForm,existing_digital_setup:e.target.value})} placeholder="Only note what the representative confirmed or showed."/></label>
            <label>Customer-confirmed need <textarea rows={3} required minLength={8} maxLength={1500} value={discoveryForm.confirmed_need} onChange={e=>setDiscoveryForm({...discoveryForm,confirmed_need:e.target.value})} placeholder="What problem did the owner/manager say they want solved?"/></label>
            <label>Requested deliverables / scope<textarea rows={2} maxLength={1200} value={discoveryForm.requested_scope} onChange={e=>setDiscoveryForm({...discoveryForm,requested_scope:e.target.value})} placeholder="Menu, website, gallery, branch pages, enquiry route…"/></label>
            <div className="form-row">
              <label>Customer timeline<input maxLength={250} value={discoveryForm.timeline} onChange={e=>setDiscoveryForm({...discoveryForm,timeline:e.target.value})} placeholder="e.g. before next month"/></label>
              <label>Budget context<input maxLength={250} value={discoveryForm.budget_context} onChange={e=>setDiscoveryForm({...discoveryForm,budget_context:e.target.value})} placeholder="Not discussed / customer range"/></label>
            </div>
            <label className="discovery-check"><input type="checkbox" disabled={discoveryForm.decision_maker_status!=='confirmed'} checked={discoveryForm.proposal_requested} onChange={e=>setDiscoveryForm({...discoveryForm,proposal_requested:e.target.checked,proposal_request_evidence:e.target.checked?discoveryForm.proposal_request_evidence:''})}/> Customer explicitly asked to receive a proposal</label>
            {discoveryForm.decision_maker_status!=='confirmed'&&<p className="form-hint">Confirm the representative is the decision-maker before recording a proposal request. A proposal request is not general marketing consent.</p>}
            {discoveryForm.proposal_requested&&<label>Proposal request evidence <textarea rows={2} required minLength={8} maxLength={500} value={discoveryForm.proposal_request_evidence} onChange={e=>setDiscoveryForm({...discoveryForm,proposal_request_evidence:e.target.value})} placeholder="Record what they asked for, when and in which context."/></label>}
            <label>Next step <textarea rows={2} required minLength={3} maxLength={500} value={discoveryForm.next_step} onChange={e=>setDiscoveryForm({...discoveryForm,next_step:e.target.value})} placeholder="What action is agreed, and who owns it?"/></label>
            <label>Follow-up date<input type="date" min={discoveryForm.interaction_date||undefined} value={discoveryForm.follow_up_on} onChange={e=>setDiscoveryForm({...discoveryForm,follow_up_on:e.target.value})}/></label>
            <p className="form-hint">Saving records the meeting only. It does not create a proposal, grant general marketing consent, send email/WhatsApp or activate an agent. Record separate channel-specific permission before any electronic follow-up.</p>
            <button className="secondary-button" disabled={loading}>Save customer discovery</button>
          </form>}
        </div>
        {businessDetail.closer_summary&&<div className="detail-section closer-summary-section">
          <div className="detail-section-heading"><h3>CLOSER · Internal next-step guidance</h3><span className={'status-chip '+(businessDetail.closer_summary.qualification==='discovery_recorded'?'active':businessDetail.closer_summary.qualification==='needs_clarification'?'pending':'disabled')}>{businessDetail.closer_summary.qualification.replaceAll('_',' ')}</span></div>
          <p className="form-hint">Based on the latest saved customer discovery only. This is internal guidance, not a customer-facing recommendation or an automated action.</p>
          <div className="discovery-tags"><span>Discovery: {businessDetail.closer_summary.interaction_date}</span><span>Follow-up: {businessDetail.closer_summary.follow_up_on||'No agreed date recorded'}</span><span>{businessDetail.closer_summary.recorded_facts.proposal_requested?'Proposal request recorded':'No proposal request recorded'}</span></div>
          <div className="discovery-copy"><b>Recorded next step</b><p>{businessDetail.closer_summary.next_step}</p></div>
          <div className="detail-section-heading"><h3>Evidence-based suggestions</h3></div>
          <div className="detail-list">{businessDetail.closer_summary.suggestions.map((suggestion,index)=><div className="detail-list-row" key={index}><div><span>{suggestion}</span></div></div>)}</div>
          <p className="form-hint">{businessDetail.closer_summary.limitations.join(' ')}</p>
        </div>}
        <div className="detail-section">
          <div className="detail-section-heading"><h3>SIGNAL · Evidence-based qualification</h3><span>Explainable 0–100 model</span></div>
          <p className="form-hint">Har factor ke liye score aur evidence note/reference lazmi hai. Agar koi baat maloom nahi, guess na karein—pehle research ya discovery record karein. Notes owner-entered hain, independently verified nahi. Contactability marketing permission nahi hoti.</p>
          <form className="detail-form" onSubmit={saveScore}>
            <div className="score-grid">{[
              ['needFit','Service need fit · 30%'],['businessPotential','Business potential · 25%'],['digitalGap','Observable digital gap · 20%'],['contactability','Contact route availability · 15%'],['marketFit','Market fit · 10%'],
            ].map(([key,label])=><div className="score-evidence-field" key={key}>
              <label>{label}<input type="number" min="0" max="100" required value={scoreForm[key as keyof typeof scoreForm]} onChange={e=>setScoreForm({...scoreForm,[key]:Number(e.target.value)})}/></label>
              <label>Evidence note / reference<textarea required minLength={8} maxLength={1000} rows={2} value={scoreEvidence[key as keyof typeof scoreEvidence]} onChange={e=>setScoreEvidence({...scoreEvidence,[key]:e.target.value})} placeholder="Observed fact, source URL, ya discovery record reference"/></label>
            </div>)}</div>
            <button className="secondary-button" disabled={loading}>Calculate and record evidence-based score</button>
          </form>
        </div>
        {member?.role==='owner'&&businessDetail.contacts.length>0&&<div className="detail-section permission-section">
          <div className="detail-section-heading"><h3>Contact permission evidence</h3><span>Owner only</span></div>
          <p className="form-hint">Only record an explicit, current permission you have independently verified. A public email or phone number is not consent. This action does not send anything.</p>
          <form className="detail-form" onSubmit={recordPermission}>
            <label>Contact<select required value={permissionForm.contact_id} onChange={e=>{const contact=businessDetail.contacts.find(c=>c.id===e.target.value);const channel=contactSupportsPermissionChannel(contact,permissionForm.channel)?permissionForm.channel:(['email','whatsapp','phone','website_chat'] as const).find(item=>contactSupportsPermissionChannel(contact,item))||'';setPermissionForm({...permissionForm,contact_id:e.target.value,channel,owner_confirmed_explicit_permission:false});}}><option value="">Select contact</option>{businessDetail.contacts.map(c=><option value={c.id} key={c.id}>{c.display_name||c.business_email||c.business_phone||c.id}</option>)}</select></label>
            <div className="form-row"><label>Channel<select required value={permissionForm.channel} onChange={e=>setPermissionForm({...permissionForm,channel:e.target.value,owner_confirmed_explicit_permission:false})}><option value="">Select an available channel</option><option value="email" disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),'email')}>Email</option><option value="whatsapp" disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),'whatsapp')}>WhatsApp</option><option value="phone" disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),'phone')}>Phone</option><option value="website_chat" disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),'website_chat')}>Website chat</option></select></label><p className="form-hint">Only channels with a valid matching contact route are selectable; this is not consent. For WhatsApp, independently verify that the stored number is an active WhatsApp account. A phone number or public website alone does not grant permission.</p><label>Purpose<input required value={permissionForm.purpose} onChange={e=>setPermissionForm({...permissionForm,purpose:e.target.value,owner_confirmed_explicit_permission:false})}/><small className="form-hint">For ECHO drafts, use exactly: customer_requested_service_response. Only use this when the customer explicitly asked for a reply about the requested service.</small></label></div>
            <label>Evidence reference<input required minLength={8} maxLength={500} value={permissionForm.evidence_ref} onChange={e=>setPermissionForm({...permissionForm,evidence_ref:e.target.value,owner_confirmed_explicit_permission:false})} placeholder="Customer's request record, email/thread reference or dated meeting note"/></label>
            <label className="discovery-check"><input type="checkbox" required checked={permissionForm.owner_confirmed_explicit_permission} onChange={e=>setPermissionForm({...permissionForm,owner_confirmed_explicit_permission:e.target.checked})}/> I personally verified that this customer explicitly gave current permission for this exact contact, channel and purpose. A public directory listing is not consent.</label>
            <p className="form-hint">This attestation is recorded with the permission evidence. It does not send a message or activate an agent.</p>
            <button className="secondary-button" disabled={loading||!permissionForm.owner_confirmed_explicit_permission}>Record verified permission</button>
          </form>
        </div>}

        <div className="detail-section">
          <div className="detail-section-heading"><h3>Accepted projects & payment</h3><span>{businessDetail.deals.length} deals</span></div>
          {businessDetail.deals.length===0?<p className="muted">No accepted project recorded. A proposal or verbal interest is not a sale.</p>:<div className="deal-list">{businessDetail.deals.map(deal=><article className="deal-card" key={deal.id}>
            <div className="deal-header"><div><b>{deal.currency} {(deal.value_minor/100).toLocaleString()}</b><span>{deal.status.replaceAll('_',' ')} · {deal.verification_status}</span></div><span className={'status-chip '+(deal.status==='won'?'active':'draft')}>{deal.status==='won'?'PAID / VERIFIED':'PENDING PAYMENT'}</span></div>
            <div className="deal-evidence"><span>Acceptance: {deal.customer_acceptance_ref||'Not recorded'}</span>{deal.payment_evidence_ref&&<span>Payment reference: {deal.payment_evidence_ref}</span>}{deal.paid_at&&<span>Paid: {deal.paid_at}</span>}</div>
            {deal.status!=='won'&&member?.role==='owner'&&<div className="deal-verify">
              <label>Payment evidence reference<input minLength={8} value={paymentEvidence[deal.id]?.payment_evidence_ref||''} onChange={e=>setPaymentEvidence({...paymentEvidence,[deal.id]:{payment_evidence_ref:e.target.value,paid_at:paymentEvidence[deal.id]?.paid_at||'',owner_confirmed_payment_cleared:false}})} placeholder="Bank transfer / receipt reference"/></label>
              <label>Payment date<input type="datetime-local" value={formatKarachiDateTimeLocal(paymentEvidence[deal.id]?.paid_at||'')} onChange={e=>setPaymentEvidence({...paymentEvidence,[deal.id]:{payment_evidence_ref:paymentEvidence[deal.id]?.payment_evidence_ref||'',paid_at:parseKarachiDateTimeLocal(e.target.value)||'',owner_confirmed_payment_cleared:false}})}/></label>
              <label className="discovery-check"><input type="checkbox" checked={paymentEvidence[deal.id]?.owner_confirmed_payment_cleared||false} onChange={e=>setPaymentEvidence({...paymentEvidence,[deal.id]:{payment_evidence_ref:paymentEvidence[deal.id]?.payment_evidence_ref||'',paid_at:paymentEvidence[deal.id]?.paid_at||'',owner_confirmed_payment_cleared:e.target.checked}})}/> I independently checked the business account and confirmed the funds are cleared and match this deal. A reference or receipt alone is not enough.</label>
              <button className="secondary-button" disabled={loading||!paymentEvidence[deal.id]?.owner_confirmed_payment_cleared||!paymentEvidence[deal.id]?.payment_evidence_ref.trim()||!paymentEvidence[deal.id]?.paid_at} onClick={()=>void verifyDealPayment(deal.id)}>Verify cleared payment & mark Won</button>
            </div>}
          </article>)}</div>}
          {member?.role==='owner'&&<form className="detail-form" onSubmit={createAcceptedDeal}>
            <b>Record customer acceptance</b>
            <p className="form-hint">Only record acceptance against an approved, unexpired proposal. Confirm that the customer's written acceptance matches the exact scope, price, delivery and payment/tax terms. The deal remains pending payment; no revenue is counted.</p>
            <label>Approved proposal<select required value={acceptedDealForm.proposal_id} onChange={e=>setAcceptedDealForm({...acceptedDealForm,proposal_id:e.target.value,owner_confirmed_written_acceptance:false})}><option value="">Select an approved proposal</option>{proposals.filter(item=>item.business_id===businessDetail.business.id&&item.status==='approved').map(item=><option value={item.id} key={item.id}>{item.proposal_title} · {item.currency} {(item.total_minor/100).toLocaleString()}</option>)}</select></label>
            {!proposals.some(item=>item.business_id===businessDetail.business.id&&item.status==='approved')&&<p className="form-hint">No approved proposal is available for this business. An owner-approved proposal is required before acceptance can be recorded.</p>}
            <label>Customer acceptance evidence reference<input required minLength={8} maxLength={500} value={acceptedDealForm.customer_acceptance_ref} onChange={e=>setAcceptedDealForm({...acceptedDealForm,customer_acceptance_ref:e.target.value,owner_confirmed_written_acceptance:false})} placeholder="Signed scope / accepted proposal / written confirmation reference"/></label>
            <label className="discovery-check"><input type="checkbox" required checked={acceptedDealForm.owner_confirmed_written_acceptance} onChange={e=>setAcceptedDealForm({...acceptedDealForm,owner_confirmed_written_acceptance:e.target.checked})}/> I personally checked the customer's written acceptance and confirmed it matches the approved proposal, including scope, price, delivery and payment/tax terms.</label>
            <button className="secondary-button" disabled={loading||!acceptedDealForm.owner_confirmed_written_acceptance||!acceptedDealForm.proposal_id}>Record accepted project</button>
          </form>}
        </div>

        <div className="detail-section">
          <div className="detail-section-heading"><h3>Activity history</h3><span>{businessDetail.events.length} events</span></div>
          <div className="detail-list">{businessDetail.events.slice(0,10).map(event=><div className="detail-list-row" key={event.id}><div><b>{event.event_type.replaceAll('_',' ')}</b><span>{event.created_at}</span></div></div>)}</div>
        </div>
        <div className="modal-actions"><button className="secondary-button" onClick={()=>setBusinessDetail(null)}>Close profile</button></div>
      </section>
    </div>}

    {showService&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowService(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="service-title" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">SERVICE CATALOG</div><h2 id="service-title">Add a service</h2></div><button className="icon-button" onClick={()=>setShowService(false)} aria-label="Close"><X size={17}/></button></div><form onSubmit={saveService} className="stack-form"><label>Service name<input required minLength={2} maxLength={100} value={serviceForm.name} onChange={e=>setServiceForm({...serviceForm,name:e.target.value})}/></label><label>Category<select value={serviceForm.category} onChange={e=>setServiceForm({...serviceForm,category:e.target.value})}><option value="development">Development</option><option value="automation">Automation</option><option value="creative">Creative</option><option value="marketing">Marketing</option></select></label><label>Description<textarea maxLength={2000} value={serviceForm.description} onChange={e=>setServiceForm({...serviceForm,description:e.target.value})}/></label><div className="form-row"><label>Minimum price<input type="number" min="0" max="9007199254740991" step="1" value={serviceForm.price_min} onChange={e=>setServiceForm({...serviceForm,price_min:e.target.value})}/></label><label>Maximum price<input type="number" min="0" max="9007199254740991" step="1" value={serviceForm.price_max} onChange={e=>setServiceForm({...serviceForm,price_max:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowService(false)}>Cancel</button><button className="primary-button" disabled={loading}>{loading?'Saving…':'Save draft'}</button></div></form></section></div>}
  </main>;
}
