import { describe, expect, it } from 'vitest';
import { buildScoutSourceReadiness, type ScoutSourceRecord } from '../src/shared/scout';
import { buildLensEvidenceDigest, type LensSourceRecord } from '../src/shared/lensDigest';
import { buildSignalReview, type LeadScoreReviewRecord } from '../src/shared/signalReview';
import { buildEchoDraft } from '../src/shared/echo';
import { buildRelayHandover } from '../src/shared/relay';
import { buildCloserSummary, type CloserDiscovery } from '../src/shared/closer';
import { buildPulseReport, type PulseFollowUpRecord } from '../src/shared/pulse';
import { buildStudioReadinessDigest, type StudioProposalRequest } from '../src/shared/studio';
import { buildOrbitQueueAudit, type OrbitTaskSnapshot } from '../src/shared/orbit';
import { buildBeaconReport } from '../src/shared/beacon';

const generatedAt = '2026-12-17T10:00:00.000Z';

function makeDemoBeaconDb() {
  const statements: string[] = [];
  const db = {
    prepare(sql: string) {
      statements.push(sql.trim());
      return {
        first: async () => {
          if (sql.includes("FROM discovery_records WHERE decision_maker_status='confirmed'")) return { total: 1 };
          if (sql.includes('FROM businesses')) return { total: 2 };
          if (sql.includes('FROM discovery_records')) return { total: 1 };
          if (sql.includes('FROM agents')) return { total: 10, enabled: 0 };
          if (sql.includes('FROM service_packages')) return { total: 0 };
          if (sql.includes('FROM services')) return { total: 0 };
          if (sql.includes('FROM agency_profile')) return { legal_name: 'Demo Workspace', identity_verified: 0 };
          if (sql.includes('FROM proposals')) return { total: 0 };
          if (sql.includes('FROM deals WHERE status IN')) return { total: 0 };
          return { total: 0 };
        },
        all: async () => ({
          results: sql.includes('FROM businesses GROUP BY pipeline_stage')
            ? [{ stage: 'new', total: 2 }]
            : [],
        }),
      };
    },
  };
  return { db: db as unknown as D1Database, statements };
}

describe('synthetic ten-agent walkthrough (no production data)', () => {
  it('executes every agent helper on isolated Cafe Demo fixtures and performs SELECTs only', async () => {
    // SCOUT: the source is intentionally under review, so discovery automation stays unavailable.
    const scoutSource: ScoutSourceRecord = {
      id: 'demo-source-1',
      name: 'Cafe Demo public listing',
      source_type: 'public_listing',
      base_url: 'https://example.invalid/cafe-demo',
      terms_url: null,
      access_method: 'manual_research',
      status: 'under_review',
      automation_allowed: 0,
      adapter_id: null,
      adapter_enabled: 0,
      rate_limit_per_minute: 0,
      daily_limit: 0,
      review_notes: null,
      approved_by_member_id: null,
      reviewed_at: null,
    };
    const scout = buildScoutSourceReadiness([scoutSource], generatedAt);

    // LENS: one owner-reviewed statement and one unverified statement remain distinct.
    const lensBase: LensSourceRecord = {
      id: 'demo-evidence-1',
      business_id: 'demo-business-1',
      business_name: 'Cafe Demo',
      source_url: 'https://example.invalid/cafe-demo/menu',
      source_name: 'Cafe Demo sample menu',
      collection_method: 'manual',
      evidence_summary: 'The sample page lists a menu section.',
      captured_at: generatedAt,
      status: 'verified',
      review_note: 'Owner checked this sample statement for the walkthrough.',
      reviewed_by_member_id: 'demo-owner',
      reviewed_at: generatedAt,
    };
    const lens = buildLensEvidenceDigest([
      lensBase,
      {
        ...lensBase,
        id: 'demo-evidence-2',
        status: 'unverified',
        review_note: null,
        reviewed_by_member_id: null,
        reviewed_at: null,
      },
    ], generatedAt);

    // SIGNAL: arithmetic is rechecked against synthetic, user-entered evidence notes.
    const scores = {
      needFit: 80,
      businessPotential: 70,
      digitalGap: 90,
      contactability: 60,
      marketFit: 50,
    };
    const signalRecord: LeadScoreReviewRecord = {
      id: 'demo-score-1',
      business_id: 'demo-business-1',
      business_name: 'Cafe Demo',
      score: 74,
      priority: 'medium',
      factors_json: JSON.stringify({
        scores,
        evidence: {
          needFit: 'Synthetic need evidence',
          businessPotential: 'Synthetic size evidence',
          digitalGap: 'Synthetic website evidence',
          contactability: 'Synthetic contact evidence',
          marketFit: 'Synthetic market evidence',
        },
      }),
    };
    const signal = buildSignalReview([signalRecord], generatedAt);

    // ECHO: creates a draft scaffold only; the test fixture is not a real inbound message.
    const echo = buildEchoDraft({
      business_name: 'Cafe Demo',
      contact_name: 'Demo Contact',
      channel: 'website_chat',
      customer_message: 'Please share details about a sample website refresh.',
    });

    // RELAY: preserves the synthetic message verbatim and leaves review to a human.
    const relay = buildRelayHandover({
      business_name: 'Cafe Demo',
      channel: 'website',
      body: 'Please share details about a sample website refresh.',
      recorded_at: generatedAt,
    });

    // CLOSER: summarizes only the supplied sample discovery fields.
    const closerDiscovery: CloserDiscovery = {
      interaction_date: '2026-12-17',
      decision_maker_status: 'confirmed',
      interest_level: 'high',
      confirmed_need: 'A sample website refresh was requested.',
      requested_scope: 'A sample home page and menu page.',
      timeline: 'Not supplied',
      budget_context: '',
      proposal_requested: 0,
      proposal_request_evidence: '',
      next_step: 'Owner review of sample notes',
      follow_up_on: null,
    };
    const closer = buildCloserSummary(closerDiscovery);

    // PULSE: classifies only three explicit fixture dates.
    const followUp = (id: string, date: string): PulseFollowUpRecord => ({
      discovery_record_id: 'demo-discovery-' + id,
      business_id: 'demo-business-' + id,
      business_name: 'Cafe Demo ' + id,
      interaction_date: '2026-12-17',
      next_step: 'Review sample discovery notes',
      follow_up_on: date,
    });
    const pulse = buildPulseReport([
      followUp('overdue', '2026-12-16'),
      followUp('today', '2026-12-17'),
      followUp('upcoming', '2026-12-18'),
    ], '2026-12-17');

    // STUDIO: no active package means no proposal readiness; nothing is drafted.
    const proposalRequest: StudioProposalRequest = {
      discovery_record_id: 'demo-discovery-1',
      business_id: 'demo-business-1',
      business_name: 'Cafe Demo',
      interaction_date: '2026-12-17',
      confirmed_need: 'A sample website refresh was requested.',
      requested_scope: 'A sample home page and menu page.',
      proposal_request_evidence: 'No explicit proposal request in this fixture.',
      timeline: '',
      budget_context: '',
    };
    const studio = buildStudioReadinessDigest([proposalRequest], [], generatedAt);

    // ORBIT: a queued fixture task is flagged because both global and agent pauses apply.
    const task: OrbitTaskSnapshot = {
      id: 'demo-task-1',
      agent_id: 'demo-agent-scout',
      agent_name: 'SCOUT Demo',
      agent_role: 'lead_discovery',
      agent_enabled: 0,
      agent_status: 'paused',
      task_type: 'scout_source_readiness_digest',
      status: 'queued',
      run_after: generatedAt,
      lease_until: null,
      claim_token: null,
      attempts: 0,
      last_error_code: null,
    };
    const orbit = buildOrbitQueueAudit([task], true, generatedAt);

    // BEACON: execute the real reporting helper against a SELECT-only in-memory D1 stub.
    const { db, statements } = makeDemoBeaconDb();
    const beacon = await buildBeaconReport(db, generatedAt);

    expect([
      scout.agent,
      lens.agent,
      signal.agent,
      'ECHO',
      'RELAY',
      'CLOSER',
      'PULSE',
      'STUDIO',
      orbit.agent,
      beacon.agent,
    ]).toEqual(['SCOUT', 'LENS', 'SIGNAL', 'ECHO', 'RELAY', 'CLOSER', 'PULSE', 'STUDIO', 'ORBIT', 'BEACON']);

    expect(scout).toMatchObject({ mode: 'read_only', total_sources: 1, under_review: 1, approved_automation_ready: 0 });
    expect(lens).toMatchObject({ mode: 'read_only', total: 2, owner_reviewed: 1, unverified: 1 });
    expect(signal).toMatchObject({ mode: 'read_only', total: 1, consistent: 1, needs_manual_review: 0 });
    expect(echo).toMatchObject({ status: 'internal_draft_only', send_enabled: false });
    expect(echo.body).toContain('Please share details about a sample website refresh.');
    expect(relay.handover_status).toBe('owner_review_required');
    expect(relay.customer_message_verbatim).toBe('Please share details about a sample website refresh.');
    expect(closer.recorded_facts.proposal_requested).toBe(false);
    expect(closer.recorded_facts.budget_context).toBe('');
    expect(pulse).toMatchObject({ total: 3, overdue: 1, due_today: 1, upcoming: 1 });
    expect(studio).toMatchObject({ mode: 'read_only', total: 1, blocked_no_active_package: 1 });
    expect(orbit).toMatchObject({ mode: 'read_only', globally_paused: true, total: 1, queued: 1, needs_owner_review: 1 });
    expect(orbit.items[0].attention_flags).toContain('GLOBAL_PAUSE_ACTIVE');
    expect(orbit.items[0].attention_flags).toContain('AGENT_NOT_ENABLED');
    expect(beacon).toMatchObject({
      mode: 'read_only',
      businesses: { total: 2 },
      agents: { total: 10, enabled: 0 },
      catalog: { active_services: 0, active_packages: 0 },
    });

    // The fake D1 exposes only prepare/first/all; all 15 statements are SELECTs.
    expect(statements).toHaveLength(15);
    expect(statements.every(sql => /^SELECT\b/i.test(sql))).toBe(true);
  });
});
