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
