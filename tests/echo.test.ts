import { describe, expect, it } from 'vitest';
import { buildEchoDraft, ECHO_PERMISSION_PURPOSE } from '../src/shared/echo';

describe('ECHO internal reply drafts', () => {
  it('requires a narrow customer-requested response permission purpose', () => {
    expect(ECHO_PERMISSION_PURPOSE).toBe('customer_requested_service_response');
  });
  it('quotes the actual inbound message and requires owner review', () => {
    const draft = buildEchoDraft({business_name:'Brandwala Digital Studio',contact_name:'Ayesha',channel:'email',customer_message:'Please share your website development details.'});
    expect(draft.subject).toContain('Re:');
    expect(draft.body).toContain('Ayesha');
    expect(draft.body).toContain('Please share your website development details.');
    expect(draft.body).toContain('[OWNER REVIEW:');
    expect(draft.send_enabled).toBe(false);
    expect(draft.status).toBe('internal_draft_only');
  });
  it('does not invent prices, timelines or package commitments', () => {
    const draft = buildEchoDraft({business_name:'Brandwala Digital Studio',contact_name:null,channel:'whatsapp',customer_message:'What do you offer?'});
    expect(draft.body).not.toMatch(/PKR\s*\d|within \d+ days|guaranteed/i);
    expect(draft.notes.join(' ')).toContain('No service details, price, delivery estimate');
  });
});

describe('ECHO agency identity',()=>{
  it('uses the configured agency display name instead of hard-coded Brandwala text',()=>{
    const draft=buildEchoDraft({business_name:'Example Studio',contact_name:'Ayesha',channel:'email',customer_message:'Hello'});
    expect(draft.subject).toContain('Example Studio');
    expect(draft.body).toContain('Thank you for contacting Example Studio.');
    expect(draft.body).toContain('\nExample Studio\n');
    expect(draft.body).not.toContain('Brandwala Digital Studio');
  });
});