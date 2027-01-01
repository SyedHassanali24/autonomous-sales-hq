import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const studio = readFileSync(new URL('../src/shared/studio.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('STUDIO scheduled proposal-readiness digest', () => {
  const loaderStart = worker.indexOf('async function loadStudioReadinessDigest');
  const loaderEnd = worker.indexOf('async function loadSignalReviewDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only explicitly requested discoveries and active published packages', () => {
    expect(loader).toContain("d.proposal_requested=1 AND d.decision_maker_status='confirmed'");
    expect(loader).toContain("p.status='active' AND s.status='active' AND p.price_minor>0");
    expect(loader).toContain('buildStudioReadinessDigest(requests.results||[],packages.results||[]');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('runs only for STUDIO proposals role and remains read-only', () => {
    expect(policy).toContain("if (role === 'proposals') return 'studio_readiness_digest';");
    expect(handler).toContain("task.task_type==='studio_readiness_digest'");
    expect(handler).toContain('No proposal draft was created or sent.');
    expect(worker).toContain("t.task_type='studio_readiness_digest' AND a.role='proposals'");
    expect(studio).toContain("mode:'read_only'");
  });

  it('requires recorded scope and proposal-request evidence for owner review candidacy', () => {
    expect(studio).toContain("request.proposal_request_evidence.trim().length>=8");
    expect(studio).toContain('requested_scope_recorded:hasRequestedScope');
    expect(studio).toContain("readiness==='owner_review_candidate'");
  });

  it('does not create or deliver proposals, quotes or customer messages', () => {
    expect(studio).toContain('No proposal is created, approved, delivered, or sent');
    expect(studio).toContain('No customer is contacted.');
    expect(handler).toContain('outbound_messages:0');
    expect(handler).not.toMatch(/sendMessage|sendEmail|sendWhatsApp|fetch\s*\(/i);
  });
});
