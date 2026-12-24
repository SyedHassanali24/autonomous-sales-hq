import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
const saleIntegration = readFileSync(new URL('./d1SaleTransactions.integration.test.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('owner-attested sale recording', () => {
  const acceptanceRoute = routeBlock(
    "api.post('/crm/businesses/:id/deals'",
    "api.post('/crm/deals/:id/verify-payment'",
  );
  const paymentRoute = routeBlock(
    "api.post('/crm/deals/:id/verify-payment'",
    "api.get('/services/:id/packages'",
  );

  it('restricts accepted-scope recording to the owner and requires the written-acceptance attestation', () => {
    expect(acceptanceRoute).toContain("if (actor.role !== 'owner') return c.json({ error:'OWNER_REQUIRED' },403);");
    expect(acceptanceRoute).toContain("'owner_confirmed_written_acceptance'");
    expect(acceptanceRoute).toContain("proposal.status !== 'approved'");
    expect(acceptanceRoute).toContain('p.total_minor,p.currency');
    expect(acceptanceRoute).not.toContain('body.value_minor');
    expect(acceptanceRoute).not.toContain('body.currency');
    expect(acceptanceRoute).toContain("customer_acceptance_ref,verification_status,created_at) SELECT");
    expect(acceptanceRoute).toContain("'unverified',CURRENT_TIMESTAMP");
    expect(acceptanceRoute).toContain("p.total_minor=? AND p.currency=?");
    expect(acceptanceRoute).toContain(".bind(id,body.customer_acceptance_ref.trim(),proposal.id,businessId,proposal.total_minor,proposal.currency)");
  });

  it('keeps the D1 acceptance fixture aligned with the Worker one-deal-per-proposal predicate', () => {
    expect(acceptanceRoute).toContain('NOT EXISTS (SELECT 1 FROM deals d WHERE d.proposal_id=p.id)');
    expect(acceptanceRoute).not.toContain("d.status IN ('pending_payment','won')");
    expect(saleIntegration).toContain('AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.proposal_id=p.id)');
    expect(saleIntegration).not.toContain("d.status IN ('pending_payment','won')");
  });

  it('makes deal creation and acceptance audit evidence one conditional D1 batch', () => {
    expect(acceptanceRoute).toMatch(/DB\.batch\(\[[\s\S]*INSERT INTO deals[\s\S]*NOT EXISTS[\s\S]*UPDATE businesses[\s\S]*changes\(\)>0[\s\S]*INSERT INTO lead_events[\s\S]*changes\(\)>0[\s\S]*INSERT INTO audit_log[\s\S]*changes\(\)>0/);
    expect(acceptanceRoute).toContain('owner_confirmed_written_acceptance:true');
  });

  it('bounds payment evidence references to 8–500 trimmed characters before writing audit metadata', () => {
    expect(paymentRoute).toContain('isValidPaymentEvidenceReference(body.payment_evidence_ref)');
    expect(paymentRoute).not.toContain("typeof body.payment_evidence_ref !== 'string'");
  });

  it('requires explicit owner verification before a deal becomes Won', () => {
    expect(paymentRoute).toContain("if (!hasOwnerVerifiedSaleAttestation(body,'owner_confirmed_payment_cleared'))");
    expect(paymentRoute).toContain("status='pending_payment' AND verification_status='unverified'");
    expect(paymentRoute).toContain('owner_confirmed_payment_cleared:true');
    expect(paymentRoute).toContain("UPDATE deals SET status='won',paid_at=?,payment_evidence_ref=?,verification_status='verified',verified_by_member_id=?,verified_at=CURRENT_TIMESTAMP");
    expect(paymentRoute).toContain('payment_evidence_ref:evidenceRef');
    expect(paymentRoute).toContain('paid_at:paidAtIso');
    expect(paymentRoute).toContain("action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0");
  });

  it('keeps the D1 payment fixture aligned with the Worker amount and currency snapshot guard', () => {
    expect(paymentRoute).toContain('AND value_minor=? AND currency=?');
    expect(saleIntegration).toContain('AND value_minor=? AND currency=?');
  });

  it('makes payment verification idempotent and commits its audit trail atomically', () => {
    expect(paymentRoute).toMatch(/DB\.batch\(\[[\s\S]*UPDATE deals SET status='won'[\s\S]*UPDATE businesses[\s\S]*changes\(\)>0[\s\S]*INSERT INTO lead_events[\s\S]*changes\(\)>0[\s\S]*INSERT INTO audit_log[\s\S]*changes\(\)>0/);
    expect(paymentRoute).toContain('DEAL_ALREADY_VERIFIED_OR_NOT_PENDING');
  });

  it('requires the owner-only UI to confirm both acceptance and cleared payment', () => {
    expect(app).toContain('owner_confirmed_written_acceptance');
    expect(app).toContain('owner_confirmed_payment_cleared');
    expect(app).toContain("member?.role==='owner'&&<form className=\"detail-form\" onSubmit={createAcceptedDeal}");
  });

  it('resets all sale attestations whenever a business profile is opened or switched', () => {
    const openBusiness = app.slice(app.indexOf('async function openBusiness'), app.indexOf('async function saveContact'));
    expect(openBusiness).toContain("setAcceptedDealForm({customer_acceptance_ref:'',proposal_id:'',owner_confirmed_written_acceptance:false})");
    expect(openBusiness).toContain('setPaymentEvidence({})');
  });
});
