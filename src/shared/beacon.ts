export async function buildBeaconReport(db: D1Database, generatedAt = new Date().toISOString()) {
  const [
    businessTotal,businessStages,discoveries,proposalStages,dealStages,verifiedRevenue,
    taskStages,runStages,agentTotals,activePackages,activeServices,agencyProfile,
    confirmedDiscoveries,proposalCount,acceptedProjects,
  ]=await Promise.all([
    db.prepare('SELECT COUNT(*) AS total FROM businesses').first<{total:number}>(),
    db.prepare('SELECT pipeline_stage AS stage,COUNT(*) AS total FROM businesses GROUP BY pipeline_stage ORDER BY pipeline_stage').all<{stage:string;total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM discovery_records').first<{total:number}>(),
    db.prepare('SELECT status,COUNT(*) AS total FROM proposals GROUP BY status ORDER BY status').all<{status:string;total:number}>(),
    db.prepare('SELECT status,verification_status,COUNT(*) AS total FROM deals GROUP BY status,verification_status ORDER BY status,verification_status').all<{status:string;verification_status:string;total:number}>(),
    db.prepare("SELECT currency,COALESCE(SUM(value_minor),0) AS total_minor,COUNT(*) AS deals FROM deals WHERE status='won' AND verification_status='verified' GROUP BY currency ORDER BY currency").all<{currency:string;total_minor:number;deals:number}>(),
    db.prepare('SELECT status,COUNT(*) AS total FROM tasks GROUP BY status ORDER BY status').all<{status:string;total:number}>(),
    db.prepare('SELECT status,COUNT(*) AS total FROM agent_runs GROUP BY status ORDER BY status').all<{status:string;total:number}>(),
    db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN enabled=1 THEN 1 ELSE 0 END) AS enabled FROM agents').first<{total:number;enabled:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM service_packages WHERE status='active'").first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM services WHERE status='active'").first<{total:number}>(),
    db.prepare('SELECT legal_name,identity_verified FROM agency_profile WHERE id=1').first<{legal_name:string|null;identity_verified:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM discovery_records WHERE decision_maker_status='confirmed'").first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM proposals').first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM deals WHERE status IN ('pending_payment','won') AND customer_acceptance_ref IS NOT NULL AND length(trim(customer_acceptance_ref))>=8").first<{total:number}>(),
  ]);

  return {
    agent:'BEACON',
    mode:'read_only',
    generated_at:generatedAt,
    businesses:{total:businessTotal?.total||0,by_stage:businessStages.results||[]},
    discovery_records:{total:discoveries?.total||0},
    proposals:{by_status:proposalStages.results||[]},
    deals:{by_status_and_verification:dealStages.results||[],verified_revenue:verifiedRevenue.results||[]},
    execution:{tasks_by_status:taskStages.results||[],agent_runs_by_status:runStages.results||[]},
    agents:{total:agentTotals?.total||0,enabled:agentTotals?.enabled||0},
    catalog:{active_services:activeServices?.total||0,active_packages:activePackages?.total||0},
    first_sale:{
      setup:{
        legal_name_present:!!agencyProfile?.legal_name?.trim(),
        legal_identity_verified:agencyProfile?.identity_verified===1 && !!agencyProfile?.legal_name?.trim(),
        active_services:activeServices?.total||0,
        active_packages:activePackages?.total||0,
      },
      milestones:{
        confirmed_discoveries:confirmedDiscoveries?.total||0,
        proposals_created:proposalCount?.total||0,
        accepted_projects:acceptedProjects?.total||0,
        verified_paid_deals:verifiedRevenue.results?.reduce((sum,item)=>sum+item.deals,0)||0,
      },
    },
    notes:[
      'Revenue includes only deals marked won with owner-verified payment status.',
      'This report performs database reads only; it does not enqueue tasks, call AI, access external sources or contact customers.',
    ],
  };
}
