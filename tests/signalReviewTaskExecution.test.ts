import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const signal = readFileSync(new URL('../src/shared/signalReview.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('SIGNAL scheduled score-review digest', () => {
  const loaderStart = worker.indexOf('async function loadSignalReviewDigest');
  const loaderEnd = worker.indexOf('async function loadRelayHandoverDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only the latest existing score per business', () => {
    expect(loader).toContain('ROW_NUMBER() OVER (PARTITION BY ls.business_id ORDER BY ls.scored_at DESC,ls.id DESC)');
    expect(loader).toContain('WHERE row_num=1');
    expect(loader).toContain('buildSignalReview(result.results||[],generatedAt.toISOString())');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('runs only for SIGNAL qualification role and writes a read-only review result', () => {
    expect(policy).toContain("if (role === 'qualification') return 'signal_review_digest';");
    expect(handler).toContain("task.task_type==='signal_review_digest'");
    expect(handler).toContain('SIGNAL read-only review completed. Existing scores and CRM priorities were not changed.');
    expect(worker).toContain("t.task_type='signal_review_digest' AND a.role='qualification'");
  });

  it('does not update lead scores, priorities, or business records', () => {
    expect(signal).toContain("mode:'read_only'");
    expect(signal).toContain('no score or CRM priority is created or updated');
    expect(signal).toContain('Contactability is not consent');
    expect(signal).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
  });

  it('adds no AI call or outbound action to the task handler', () => {
    expect(handler).toContain('ai_calls:0');
    expect(handler).toContain('outbound_messages:0');
    expect(handler).not.toMatch(/sendMessage|sendEmail|sendWhatsApp|fetch\s*\(/i);
  });
});
