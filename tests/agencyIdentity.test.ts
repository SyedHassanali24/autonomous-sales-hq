import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateAgencyIdentityAttestation } from '../src/shared/agencyIdentity';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

describe('agency identity owner attestation', () => {
  const valid = {
    evidence_ref: 'https://official.example.gov.pk/registration/document.pdf',
    legal_name_matches_document: true,
    owner_authorized_to_attest: true,
  };

  it('accepts an HTTPS evidence reference with both explicit Owner confirmations', () => {
    expect(validateAgencyIdentityAttestation(valid)).toEqual(valid);
  });

  it('rejects HTTP, credential-bearing, empty and oversized references', () => {
    expect(validateAgencyIdentityAttestation({ ...valid, evidence_ref: 'http://example.com/doc' })).toBeNull();
    expect(validateAgencyIdentityAttestation({ ...valid, evidence_ref: 'https://user:secret@example.com/doc' })).toBeNull();
    for (const evidence_ref of [
      'https://localhost/doc',
      'https://127.0.0.1/doc',
      'https://2130706433/doc',
      'https://service.internal/doc',
      'https://example.com:8443/doc',
      'https://example.com:8080/doc',
    ]) expect(validateAgencyIdentityAttestation({ ...valid, evidence_ref })).toBeNull();
    expect(validateAgencyIdentityAttestation({ ...valid, evidence_ref: '' })).toBeNull();
    expect(validateAgencyIdentityAttestation({ ...valid, evidence_ref: 'https://example.com/' + 'x'.repeat(1000) })).toBeNull();
  });

  it('requires both Owner statements; a URL alone cannot mark an agency identity as reviewed', () => {
    expect(validateAgencyIdentityAttestation({ ...valid, legal_name_matches_document: false })).toBeNull();
    expect(validateAgencyIdentityAttestation({ ...valid, owner_authorized_to_attest: false })).toBeNull();
    expect(validateAgencyIdentityAttestation({ evidence_ref: valid.evidence_ref })).toBeNull();
  });

  it('provides an Owner-only, evidence-backed and auditable verification route', () => {
    const start = worker.indexOf("api.post('/agency/profile/verify'");
    const end = worker.indexOf('\napi.', start + 6);
    const route = worker.slice(start, end);
    expect(route).toContain("actor.role !== 'owner'");
    expect(route).toContain('validateAgencyIdentityAttestation(body)');
    expect(route).toContain('UPDATE agency_profile SET identity_verified=1');
    expect(route).toContain('WHERE id=1 AND COALESCE(identity_verified,0)=0 AND legal_name=?');
    expect(route).toContain('.bind(current.legal_name)');
    expect(route).toContain('agency_identity_owner_attested');
    expect(route).toContain('evidence_ref:attestation.evidence_ref');
    expect(route).toContain('WHERE changes() > 0');
    expect(route).toContain('third-party certification');
  });

  it('holds manual and scheduled ECHO drafts until Owner identity attestation exists', () => {
    const manualStart = worker.indexOf("api.get('/crm/messages/:messageId/echo-draft'");
    const manualEnd = worker.indexOf('\napi.', manualStart + 6);
    const manual = worker.slice(manualStart, manualEnd);
    const digestStart = worker.indexOf('async function loadEchoDraftDigest');
    const digestEnd = worker.indexOf('async function loadLensEvidenceDigest', digestStart);
    const digest = worker.slice(digestStart, digestEnd);
    expect(manual).toContain('AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED');
    expect(manual).toContain('agencyIdentity?.identity_verified !== 1');
    expect(digest).toContain('agencyProfile?.identity_verified !== 1');
    expect(digest).toContain('total:0');
  });

  it('requires identity attestation before proposal creation and approval and rechecks in final SQL writes', () => {
    const createStart = worker.indexOf("api.post('/proposals'");
    const createEnd = worker.indexOf("api.post('/proposals/:id/approve'", createStart);
    const create = worker.slice(createStart, createEnd);
    const approveStart = worker.indexOf("api.post('/proposals/:id/approve'");
    const approveEnd = worker.indexOf("api.get('/crm/businesses/:id/deals'", approveStart);
    const approve = worker.slice(approveStart, approveEnd);
    expect(create).toContain('AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED');
    expect(create).toContain('identity_verified=1');
    expect(approve).toContain('AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED');
    expect(approve).toContain('identity_verified=1');
  });

  it('shows Owner-attested status and requires both confirmations in the Settings UI', () => {
    expect(app).toContain('OWNER ATTESTED');
    expect(app).toContain('agencyIdentityLegalNameConfirmed');
    expect(app).toContain('agencyIdentityAuthorityConfirmed');
    expect(app).toContain('/agency/profile/verify');
    expect(app).toContain('identity-check');
    expect(app).toContain('not third-party certification');
  });

  it('keeps profile edits fail-closed and clears stale evidence or confirmations from the form', () => {
    expect(worker).toContain('identity_verified=0,updated_at=CURRENT_TIMESTAMP');
    expect(app).toContain('Editing the agency profile resets this status.');
    const saveStart = app.indexOf('async function saveAgencyProfile');
    const saveEnd = app.indexOf('async function attestAgencyIdentity', saveStart);
    const saveProfile = app.slice(saveStart, saveEnd);
    expect(saveProfile).toContain("setAgencyIdentityEvidenceRef('')");
    expect(saveProfile).toContain('setAgencyIdentityLegalNameConfirmed(false)');
    expect(saveProfile).toContain('setAgencyIdentityAuthorityConfirmed(false)');
  });

  it('allows a first-time unregistered agency profile to leave legal identity blank without inventing evidence', () => {
    expect(app).toContain('Registered legal name (exact wording)');
    expect(app).toContain('Leave blank if the agency is not formally registered or you do not have official evidence.');
    expect(app).toContain('Do not invent a legal name.');
    expect(app).toContain('Proposal drafting and approval stay locked until accurate legal identity evidence is available.');
    expect(app).not.toContain('Registered legal name (exact wording)<input required');
  });
});
