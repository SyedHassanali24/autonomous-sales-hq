import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const relay = readFileSync(new URL('../src/shared/relay.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('RELAY scheduled inbound handover digest', () => {
  const loaderStart = worker.indexOf('async function loadRelayHandoverDigest');
  const loaderEnd = worker.indexOf('async function loadCloserDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only the latest inbound message for each open conversation', () => {
    expect(loader).toContain('ROW_NUMBER() OVER (PARTITION BY m.conversation_id ORDER BY m.created_at DESC,m.id DESC)');
    expect(loader).toContain("WHERE m.direction='inbound' AND c.status='open'");
    expect(loader).toContain('buildRelayHandover({');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('limits the RELAY task type to conversations role and stores a human-review handover', () => {
    expect(policy).toContain("if (role === 'conversations') return 'relay_handover_digest';");
    expect(handler).toContain("task.task_type==='relay_handover_digest'");
    expect(handler).toContain('Human review remains required; no reply or notification was sent.');
    expect(worker).toContain("t.task_type='relay_handover_digest' AND a.role='conversations'");
  });

  it('preserves customer wording and refuses to infer intent or send messages', () => {
    expect(relay).toContain('customer_message_verbatim');
    expect(relay).toContain('No reply, notification, task, consent or sales commitment is created.');
    expect(relay).toContain('no sentiment, intent, urgency or promises are inferred');
    expect(handler).toContain('outbound_messages:0');
  });
});
