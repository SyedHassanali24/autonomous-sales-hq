import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const closer = readFileSync(new URL('../src/shared/closer.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('CLOSER scheduled discovery digest', () => {
  const loaderStart = worker.indexOf('async function loadCloserDigest');
  const loaderEnd = worker.indexOf('async function loadPulseReport', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only the latest saved discovery for each business', () => {
    expect(loader).toContain('ROW_NUMBER() OVER (PARTITION BY d.business_id ORDER BY d.interaction_date DESC,d.created_at DESC),d.id DESC');
    expect(loader).toContain('WHERE row_num=1');
    expect(loader).toContain('d.decision_maker_status');
    expect(loader).toContain('d.confirmed_need');
    expect(loader).toContain('d.proposal_request_evidence');
    expect(loader).toContain('buildCloserSummary(record)');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('maps CLOSER output to an internal task result with zero external activity', () => {
    expect(handler).toContain("task.task_type==='closer_digest'");
    expect(handler).toContain('No proposals or messages were created.');
    expect(handler).toContain('ai_calls:0');
    expect(handler).toContain('outbound_messages:0');
    expect(policy).toContain("if (role === 'sales_support') return 'closer_digest';");
    expect(worker).toContain("t.task_type='closer_digest' AND a.role='sales_support'");
  });

  it('keeps guidance deterministic and limits claims to recorded facts', () => {
    expect(closer).toContain('Internal guidance only');
    expect(closer).toContain('No need, budget, urgency, buying intent or contact permission is inferred');
    expect(closer).not.toMatch(/fetch\s*\(|sendMessage|sendEmail/i);
  });
});
