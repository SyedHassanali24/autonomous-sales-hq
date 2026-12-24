import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const server = createTestServer({
  workers: [{
    projectDir: './',
    // Always replace the configured remote D1 binding with an isolated local D1.
    envOverrides: { DB: bindings.d1({ name: 'sales-hq-d1-integration-test' }) },
  }],
});
const worker = server.getWorker<typeof import('../cloudflare.config.ts')>();

const ACCEPTANCE_INSERT = `INSERT INTO deals(id,business_id,proposal_id,status,value_minor,currency,customer_acceptance_ref,verification_status,created_at)
SELECT ?,p.business_id,p.id,'pending_payment',p.total_minor,p.currency,?,'unverified',CURRENT_TIMESTAMP
FROM proposals p JOIN businesses b ON b.id=p.business_id
WHERE p.id=? AND p.business_id=? AND p.status='approved'
AND p.total_minor=? AND p.currency=?
AND (p.valid_until IS NULL OR p.valid_until >= date('now','+5 hours'))
AND b.pipeline_stage NOT IN ('won','lost','suppressed')
AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.proposal_id=p.id)`;

const PAYMENT_UPDATE = `UPDATE deals SET status='won',paid_at=?,payment_evidence_ref=?,
verification_status='verified',verified_by_member_id=?,verified_at=CURRENT_TIMESTAMP
WHERE id=? AND status='pending_payment' AND verification_status='unverified'
AND customer_acceptance_ref IS NOT NULL AND length(trim(customer_acceptance_ref))>=8 AND value_minor=? AND currency=?`;

async function seed(db: D1Database) {
  await db.prepare(
    "INSERT INTO members(id,email,display_name,role,status) VALUES ('owner-test','owner@test.invalid','Test Owner','owner','active')",
  ).run();
  await db.prepare(
    "INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-test','Test Business','test business','services','new')",
  ).run();
  await db.prepare(
    "INSERT INTO proposals(id,business_id,status,currency,total_minor) VALUES ('proposal-test','business-test','approved','PKR',4500000)",
  ).run();
}

async function acceptanceBatch(db: D1Database, dealId: string, expectedAmount = 4500000) {
  const metadata = JSON.stringify({
    deal_id: dealId,
    proposal_id: 'proposal-test',
    value_minor: expectedAmount,
    currency: 'PKR',
    owner_confirmed_written_acceptance: true,
  });
  return db.batch([
    db.prepare(ACCEPTANCE_INSERT).bind(
      dealId, 'customer-email-confirmation-123', 'proposal-test', 'business-test', expectedAmount, 'PKR',
    ),
    db.prepare(
      "UPDATE businesses SET pipeline_stage='proposal',updated_at=CURRENT_TIMESTAMP WHERE id='business-test' AND changes()>0",
    ),
    db.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'customer_acceptance_recorded',? WHERE changes()>0",
    ).bind('accept-event-'+dealId, 'business-test', 'owner-test', metadata),
    db.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0",
    ).bind('accept-audit-'+dealId, 'owner-test', 'deal_acceptance_recorded', 'deal', dealId, metadata),
  ]);
}

async function paymentBatch(db: D1Database, dealId: string, suffix: string) {
  const paidAt = '2026-12-18T10:00:00.000Z';
  const evidence = 'bank-proof-'+suffix;
  const metadata = JSON.stringify({
    deal_id: dealId,
    value_minor: 4500000,
    currency: 'PKR',
    paid_at: paidAt,
    payment_evidence_ref: evidence,
    owner_confirmed_payment_cleared: true,
  });
  return db.batch([
    db.prepare(PAYMENT_UPDATE).bind(paidAt, evidence, 'owner-test', dealId, 4500000, 'PKR'),
    db.prepare(
      "UPDATE businesses SET pipeline_stage='won',updated_at=CURRENT_TIMESTAMP WHERE id='business-test' AND changes()>0",
    ),
    db.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'sale_payment_verified',? WHERE changes()>0",
    ).bind('payment-event-'+suffix, 'business-test', 'owner-test', metadata),
    db.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0",
    ).bind('payment-audit-'+suffix, 'owner-test', 'sale_payment_verified', 'deal', dealId, metadata),
  ]);
}

describe('D1 sale transaction integration', () => {
  beforeAll(async () => {
    await server.listen();
  });

  beforeEach(async () => {
    await worker.applyD1Migrations('DB', { dir: 'database/migrations' });
    const env = await worker.getEnv();
    await seed(env.DB);
  });

  afterEach(async () => {
    await server.reset();
  });

  afterAll(async () => {
    await server.close();
  });

  it('rejects a stale proposal amount snapshot without creating a deal or audit trail', async () => {
    const env = await worker.getEnv();
    const writes = await acceptanceBatch(env.DB, 'deal-stale', 4499999);
    expect(writes[0]?.meta.changes).toBe(0);

    const deal = await env.DB.prepare("SELECT id FROM deals WHERE id='deal-stale'").first();
    const event = await env.DB.prepare("SELECT id FROM lead_events WHERE event_type='customer_acceptance_recorded'").first();
    const audit = await env.DB.prepare("SELECT id FROM audit_log WHERE action='deal_acceptance_recorded'").first();
    expect(deal).toBeNull();
    expect(event).toBeNull();
    expect(audit).toBeNull();
  });

  it('serializes concurrent acceptance attempts to one pending deal and one audit trail', async () => {
    const env = await worker.getEnv();
    const [first, second] = await Promise.all([
      acceptanceBatch(env.DB, 'deal-accept-first'),
      acceptanceBatch(env.DB, 'deal-accept-second'),
    ]);
    expect([first[0]?.meta.changes, second[0]?.meta.changes].sort()).toEqual([0, 1]);

    const deals = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-test' AND status='pending_payment'",
    ).first<{count:number}>();
    const events = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'",
    ).first<{count:number}>();
    const audits = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'",
    ).first<{count:number}>();

    expect(deals?.count).toBe(1);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });

  it('serializes concurrent payment retries to one Won transition and one audit trail', async () => {
    const env = await worker.getEnv();
    const accepted = await acceptanceBatch(env.DB, 'deal-payment');
    expect(accepted[0]?.meta.changes).toBe(1);

    const [first, second] = await Promise.all([
      paymentBatch(env.DB, 'deal-payment', 'first'),
      paymentBatch(env.DB, 'deal-payment', 'second'),
    ]);
    expect([first[0]?.meta.changes, second[0]?.meta.changes].sort()).toEqual([0, 1]);

    const deal = await env.DB.prepare(
      "SELECT status,verification_status,payment_evidence_ref,verified_by_member_id FROM deals WHERE id='deal-payment'",
    ).first<{status:string;verification_status:string;payment_evidence_ref:string;verified_by_member_id:string}>();
    const events = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='sale_payment_verified'",
    ).first<{count:number}>();
    const audits = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='sale_payment_verified'",
    ).first<{count:number}>();

    expect(deal).toMatchObject({
      status: 'won',
      verification_status: 'verified',
      verified_by_member_id: 'owner-test',
    });
    expect(deal?.payment_evidence_ref).toMatch(/^bank-proof-/);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });
});
