import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateProposalApprovalNote, validateProposalInput, validateProposalTaxEvidenceRef, validateProposalTaxReview, validateProposalTaxTreatmentNote } from '../src/shared/proposals';

const validProposal = {
  discovery_record_id: 'discovery-00000001',
  service_package_id: 'package-00000001',
  proposal_title: 'Restaurant website and menu proposal',
  valid_until: '2027-01-05',
  payment_terms: '50% kickoff and 50% before final handover.',
  tax_treatment_note: 'Tax treatment pending SRB classification; confirm before customer issue.',
  scope_items: ['Responsive website up to four pages', 'Mobile digital menu'],
  exclusions: ['Online payment gateway', 'POS integration'],
  assumptions: ['Customer supplies approved photos and menu prices'],
};

describe('owner-reviewed proposal validation', () => {
  it('accepts a complete proposal draft snapshot', () => {
    expect(validateProposalInput(validProposal)).toEqual(validProposal);
  });

  it('rejects a malformed expiry date', () => {
    expect(validateProposalInput({ ...validProposal, valid_until: '2027-02-30' })).toBeNull();
  });

  it('requires a customer discovery and active package reference', () => {
    expect(validateProposalInput({ ...validProposal, discovery_record_id: '' })).toBeNull();
    expect(validateProposalInput({ ...validProposal, service_package_id: '' })).toBeNull();
  });

  it('rejects duplicate or oversized scope entries', () => {
    expect(validateProposalInput({ ...validProposal, scope_items: ['Menu item', 'Menu item'] })).toBeNull();
    expect(validateProposalInput({ ...validProposal, scope_items: Array(21).fill('Feature') })).toBeNull();
  });

  it('requires explicit exclusions and payment terms', () => {
    expect(validateProposalInput({ ...validProposal, exclusions: [] })).toBeNull();
    expect(validateProposalInput({ ...validProposal, payment_terms: '' })).toBeNull();
  });

  it('requires a meaningful internal approval note', () => {
    expect(validateProposalApprovalNote('Looks good')).toBe('Looks good');
    expect(validateProposalApprovalNote('ok')).toBeNull();
  });
});

describe('proposal tax-treatment approval gate', () => {
  it('blocks pending or generic tax placeholders', () => {
    expect(validateProposalTaxTreatmentNote('Tax treatment pending SRB classification; confirm before customer issue.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('Tax treatment to be confirmed later by adviser.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB classification not confirmed; treatment is recorded for the exact services in this proposal.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB classification remains unconfirmed for the exact listed service scope and supply period.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB advice says the classification is subject to confirmation after review.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB classification is undetermined for the exact service scope in this proposal.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB classification remains provisional pending final advice for this exact service scope.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB has not classified this service; treatment is recorded for the exact listed scope.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB has not issued a classification letter for the listed service scope.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB classification remains unclear for this exact service scope and supply period.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB is still considering the correct classification for these services.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('Tax adviser says the classification may change after further review.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('No final SRB classification exists for this service scope.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB expects to issue a classification later for this exact service.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB written advice reviewed, but the classification remains unclear for the exact listed scope and supply period.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('Tax adviser reviewed this note, but treatment is not yet final and may change.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('SRB guidance for this service scope and tax treatment.')).toBeNull();
    expect(validateProposalTaxTreatmentNote('Applicable taxes will be discussed.')).toBeNull();
  });

  it('requires a substantive note tied to an authoritative or professional basis', () => {
    expect(validateProposalTaxTreatmentNote('SRB written classification advice reviewed on 2026-12-15; applicable treatment recorded for the exact services in this proposal.')).not.toBeNull();
    expect(validateProposalTaxTreatmentNote('Tax adviser confirmed the applicable service classification and invoice treatment for the listed scope.')).not.toBeNull();
    expect(validateProposalTaxTreatmentNote('Tax rate is 15%.')).toBeNull();
  });
});

describe('proposal tax evidence review', () => {
  const confirmedNote = 'SRB written classification advice reviewed on 2026-12-16; treatment recorded for the exact listed service scope and supply period.';


  it('resets owner review state whenever tax note or evidence URL changes', () => {
    const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('setProposalTaxTreatmentNotes({...proposalTaxTreatmentNotes,[item.id]:e.target.value});setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:false})');
    expect(app).toContain('setProposalTaxEvidenceRefs({...proposalTaxEvidenceRefs,[item.id]:e.target.value});setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:false})');
  });

  it('accepts only durable HTTPS evidence references without embedded credentials', () => {
    expect(validateProposalTaxEvidenceRef('https://www.srb.gos.pk/srb/acts-rules-amendments/')).toBe('https://www.srb.gos.pk/srb/acts-rules-amendments/');
    expect(validateProposalTaxEvidenceRef('http://example.com/tax.pdf')).toBeNull();
    expect(validateProposalTaxEvidenceRef('javascript:alert(1)')).toBeNull();
    expect(validateProposalTaxEvidenceRef('https://user:password@example.com/tax.pdf')).toBeNull();
    for (const reference of [
      'https://localhost/tax.pdf',
      'https://127.0.0.1/tax.pdf',
      'https://2130706433/tax.pdf',
      'https://service.internal/tax.pdf',
      'https://example.com:8443/tax.pdf',
      'https://example.com:8080/tax.pdf',
    ]) expect(validateProposalTaxEvidenceRef(reference)).toBeNull();
    expect(validateProposalTaxEvidenceRef('')).toBeNull();
    expect(validateProposalTaxEvidenceRef('x'.repeat(1001))).toBeNull();
  });

  it('requires a confirmed tax note, HTTPS evidence reference and explicit owner review attestation', () => {
    const review = {
      tax_treatment_note: confirmedNote,
      tax_evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
      tax_evidence_reviewed: true,
    };
    expect(validateProposalTaxReview(review)).toEqual(review);
    expect(validateProposalTaxReview({ ...review, tax_evidence_reviewed: false })).toBeNull();
    expect(validateProposalTaxReview({ ...review, tax_evidence_ref: '' })).toBeNull();
    expect(validateProposalTaxReview({ ...review, tax_treatment_note: 'Tax treatment pending SRB review.' })).toBeNull();
  });
});


describe('proposal approval audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/proposals/:id/approve'");
  const end = worker.indexOf("api.get('/crm/businesses/:id/deals'", start);
  const approvalRoute = worker.slice(start, end);

  it('commits the proposal status change and both audit records in one conditional D1 batch', () => {
    expect(approvalRoute).toContain('const approvalWrites = await c.env.DB.batch([');
    expect(approvalRoute).toMatch(/UPDATE proposals SET status='approved'[\s\S]*WHERE id=\? AND status='draft'/);
    expect(approvalRoute).toMatch(/INSERT INTO lead_events[\s\S]*WHERE changes\(\) > 0/);
    expect(approvalRoute).toMatch(/INSERT INTO audit_log[\s\S]*WHERE changes\(\) > 0/);
  });

  it('rejects a second or concurrent approval when the draft transition changed no rows', () => {
    expect(approvalRoute).toContain('approvalWrites[0]?.meta?.changes ?? 0');
    expect(approvalRoute).toContain("error:'PROPOSAL_APPROVAL_RACE'");
  });
});


describe('proposal creation audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/proposals'");
  const end = worker.indexOf("api.post('/proposals/:id/approve'", start);
  const createRoute = worker.slice(start, end);

  it('rechecks customer request, active package and duplicate proposal inside the insert statement', () => {
    expect(createRoute).toContain('const createWrites = await c.env.DB.batch([');
    expect(createRoute).toContain("SELECT ?,d.business_id,'draft',sp.currency,sp.price_minor");
    expect(createRoute).toContain("d.proposal_requested=1 AND d.decision_maker_status='confirmed'");
    expect(createRoute).toContain("JOIN service_packages sp ON sp.id=? AND sp.status='active'");
    expect(createRoute).toContain("JOIN services s ON s.id=sp.service_id AND s.status='active'");
    expect(createRoute).toContain('NOT EXISTS (SELECT 1 FROM proposals existing');
    expect(createRoute).toContain("existing.status NOT IN ('declined','expired','withdrawn')");
  });

  it('writes the draft, lead event and audit row conditionally in one D1 batch', () => {
    expect(createRoute).toContain("'proposal_draft_created',? WHERE changes() > 0");
    expect(createRoute).toContain("SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(createRoute).toContain('createWrites[0]?.meta?.changes ?? 0');
    expect(createRoute).toContain("error:'PROPOSAL_NOT_CREATED'");
  });
});

describe('proposal approval final SQL revalidation',()=>{
 const worker=readFileSync(new URL('../src/worker/index.ts',import.meta.url),'utf8');
 const start=worker.indexOf("api.post('/proposals/:id/approve'"); const end=worker.indexOf("api.get('/crm/businesses/:id/deals'",start); const route=worker.slice(start,end);
 it('rechecks proposal expiry, requested discovery, decision-maker and active package/service in final UPDATE',()=>{
  expect(route).toContain("valid_until>=date('now','+5 hours')");
  expect(route).toContain("d.proposal_requested=1 AND d.decision_maker_status='confirmed'");
  expect(route).toContain("length(trim(d.proposal_request_evidence))>=8");
  expect(route).toContain("sp.status='active' AND s.status='active'");
 });
});

describe('proposal list schema compatibility', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
  const start = worker.indexOf("api.get('/proposals'");
  const end = worker.indexOf("api.get('/proposals/readiness'", start);
  const listRoute = worker.slice(start, end);
  const typeStart = app.indexOf('type Proposal = {');
  const typeEnd = app.indexOf('};', typeStart);
  const proposalType = app.slice(typeStart, typeEnd);

  it('does not reference the absent proposals.created_at column', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(listRoute).not.toContain('p.created_at');
    expect(listRoute).toContain('ORDER BY p.rowid DESC LIMIT 200');
  });

  it('keeps the client proposal type aligned with fields returned by the list query', () => {
    expect(typeStart).toBeGreaterThanOrEqual(0);
    expect(proposalType).not.toContain('created_at');
    expect(listRoute).toContain('p.tax_evidence_ref');
  });
});


describe('proposal list projection against migration-defined schema', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.get('/proposals'");
  const end = worker.indexOf("api.get('/proposals/readiness'", start);
  const route = worker.slice(start, end);
  const projection = route.match(/\bSELECT\s+([\s\S]*?)\bFROM proposals\s+p\b/i)?.[1] || '';
  const migrationFiles = readdirSync(new URL('../database/migrations/', import.meta.url))
    .filter((name) => /^\d+.*\.sql$/.test(name))
    .sort();
  const migrations = migrationFiles
    .map((name) => readFileSync(new URL(`../database/migrations/${name}`, import.meta.url), 'utf8'))
    .join('\n');
  const baseTable = migrations.match(/CREATE TABLE(?: IF NOT EXISTS)?\s+proposals\s*\(([\s\S]*?)\);/i)?.[1] || '';
  const proposalColumns = new Set<string>([
    ...Array.from(baseTable.matchAll(/^\s*([a-z_][a-z0-9_]*)\s+[a-z][a-z0-9_]*/gim), (match) => match[1]),
    ...Array.from(migrations.matchAll(/ALTER TABLE\s+proposals\s+ADD COLUMN\s+([a-z_][a-z0-9_]*)/gi), (match) => match[1]),
  ]);
  const selectedColumns = Array.from(projection.matchAll(/\bp\.([a-z_][a-z0-9_]*)\b/gi), (match) => match[1]);

  it('derives its proposal fields from the complete ordered migration history', () => {
    expect(migrationFiles.length).toBeGreaterThan(0);
    expect(baseTable).not.toBe('');
    expect(proposalColumns.size).toBeGreaterThan(0);
    expect(selectedColumns.length).toBeGreaterThan(0);
    expect(selectedColumns.every((column) => proposalColumns.has(column))).toBe(true);
  });

  it('requires the tax evidence reference to be introduced by a migration before the route selects it', () => {
    expect(migrations).toMatch(/ALTER TABLE\s+proposals\s+ADD COLUMN\s+tax_evidence_ref\s+TEXT\s+NOT NULL\s+DEFAULT\s+''/i);
    expect(proposalColumns.has('tax_evidence_ref')).toBe(true);
    expect(selectedColumns).toContain('tax_evidence_ref');
  });
});
