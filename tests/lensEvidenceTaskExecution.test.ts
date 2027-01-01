import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const lens = readFileSync(new URL('../src/shared/lensDigest.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('LENS scheduled saved-source evidence audit', () => {
  const loaderStart = worker.indexOf('async function loadLensEvidenceDigest');
  const loaderEnd = worker.indexOf('async function loadScoutSourceReadiness', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only saved source records and the latest owner-review event', () => {
    expect(loader).toContain('FROM sources s JOIN businesses b ON b.id=s.business_id');
    expect(loader).toContain("le.event_type='source_reviewed'");
    expect(loader).toContain('ORDER BY le.created_at DESC LIMIT 1');
    expect(loader).toContain('buildLensEvidenceDigest(result.results||[],generatedAt.toISOString())');
    expect(loader).not.toMatch(/fetch\s*\(|\.run\s*\(|\.batch\s*\(/i);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('maps only research role to the LENS evidence digest', () => {
    expect(policy).toContain("if (role === 'research') return 'lens_evidence_digest';");
    expect(handler).toContain("task.task_type==='lens_evidence_digest'");
    expect(worker).toContain("t.task_type='lens_evidence_digest' AND a.role='research'");
  });

  it('keeps source states separate and uses only the owner-reviewed statement', () => {
    expect(lens).toContain("evidence_state==='owner_reviewed'");
    expect(lens).toContain('specific statement documented in an owner-reviewed finding');
    expect(lens).toContain('Do not use this source');
    expect(lens).toContain('No website or API is fetched');
  });

  it('does not add research claims, new scores or messages', () => {
    expect(handler).toContain('ai_calls:0');
    expect(handler).toContain('outbound_messages:0');
    expect(handler).toContain('No score was changed.');
    expect(handler).not.toMatch(/sendMessage|sendEmail|sendWhatsApp|fetch\s*\(/i);
  });
});
