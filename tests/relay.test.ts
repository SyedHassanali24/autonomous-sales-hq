import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRelayHandover, validateInboundMessage } from '../src/shared/relay';

describe('RELAY manual inbound records', () => {
  it('accepts only a bounded inbound channel and message body', () => {
    expect(validateInboundMessage({channel:'whatsapp',body:'Please send your service details',language:'en'})).toMatchObject({channel:'whatsapp',body:'Please send your service details',contact_id:null});
    expect(validateInboundMessage({channel:'outbound',body:'Hello'})).toBeNull();
    expect(validateInboundMessage({channel:'email',body:' '.repeat(3)})).toBeNull();
    expect(validateInboundMessage({channel:'email',body:'x'.repeat(4001)})).toBeNull();
  });

  it('keeps the handover verbatim and requires human review', () => {
    const handover = buildRelayHandover({business_name:'Cafe Example',channel:'email',body:'Can you share the menu website quote?',recorded_at:'2026-12-15T10:00:00Z'});
    expect(handover.customer_message_verbatim).toBe('Can you share the menu website quote?');
    expect(handover.handover_status).toBe('owner_review_required');
    expect(handover.limitations.join(' ')).toContain('No reply, notification, task, consent');
  });
});


describe('RELAY inbound conversation audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/crm/businesses/:id/conversations/inbound'");
  const end = worker.indexOf("api.get('/crm/businesses/:id'", start);
  const inboundRoute = worker.slice(start, end);

  it('commits conversation, inbound message, lead event and audit in one D1 batch', () => {
    expect(inboundRoute).toContain('const inboundWrites = await c.env.DB.batch([');
    expect(inboundRoute).toContain('INSERT INTO conversations');
    expect(inboundRoute).toContain("INSERT INTO messages(id,conversation_id,direction,body,approval_status,created_at) SELECT ?,?,'inbound',?,'not_applicable',? WHERE changes() > 0");
    expect(inboundRoute).toContain("'inbound_conversation_recorded',? WHERE changes() > 0");
    expect(inboundRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(inboundRoute).toContain('inboundWrites[0]?.meta?.changes ?? 0');
  });

  it('keeps the action manual and never sends or notifies from inbound recording', () => {
    expect(inboundRoute).toContain("message_sent:false,customer_notified:false");
    expect(inboundRoute).not.toMatch(/fetch\s*\(|sendMessage|sendEmail|sendWhatsApp/i);
  });
});
