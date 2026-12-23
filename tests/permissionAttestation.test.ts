import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizePhoneRoute } from '../src/shared/phoneRoute';
import { contactSupportsPermissionChannel, hasOwnerVerifiedPermissionAttestation } from '../src/shared/permissions';

const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('phone route normalization', () => {
  it('accepts common formatted international numbers and normalizes compatibility digits', () => {
    expect(normalizePhoneRoute('+92 (300) 123-4567')).toBe('923001234567');
    expect(normalizePhoneRoute('＋９２ (３００) １２３-４５６７')).toBe('923001234567');
    expect(normalizePhoneRoute('(300) 123 4567')).toBe('3001234567');
  });

  it.each(['++923001234567','92+3001234567','92300//1234567','(92300 1234567','92300)1234567','()923001234567','923001234567-'])('rejects malformed phone syntax: %s', value => {
    expect(normalizePhoneRoute(value)).toBeNull();
  });
});

describe('explicit contact permission attestation', () => {
  it('accepts only an explicit boolean owner confirmation', () => {
    expect(hasOwnerVerifiedPermissionAttestation({
      owner_confirmed_explicit_permission: true,
    })).toBe(true);
  });

  it.each([
    undefined,
    null,
    [],
    {},
    { owner_confirmed_explicit_permission: false },
    { owner_confirmed_explicit_permission: 'true' },
    { owner_confirmed_explicit_permission: 1 },
  ])('rejects missing, false or malformed attestations', (value) => {
    expect(hasOwnerVerifiedPermissionAttestation(value)).toBe(false);
  });
});

describe('channel route availability is distinct from permission', () => {
  const contact = {
    business_email: 'owner@example.com',
    business_phone: '+923001234567',
    public_source_url: 'https://example.com/contact',
  };

  it.each([
    ['email', true],
    ['whatsapp', true],
    ['phone', true],
    ['website_chat', true],
    ['sms', false],
    ['', false],
    [null, false],
  ])('recognizes the route required for %s', (channel, expected) => {
    expect(contactSupportsPermissionChannel(contact, channel)).toBe(expected);
  });

  it('requires a valid matching route and never treats route availability as consent', () => {
    expect(contactSupportsPermissionChannel({ ...contact, business_email: '   ' }, 'email')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, business_email: 'not-an-email' }, 'email')).toBe(false);
    for (const email of [
      'owner@localhost',
      'owner@127.0.0.1',
      'owner@10.0.0.1',
      'owner@service.internal',
      'owner@business.example.test',
      'owner@bad_host.example.com',
      'owner@-bad.example.com',
      'owner@example..com',
      '.owner@example.com',
      'owner.@example.com',
      'owner..name@example.com',
      'owner name@example.com',
      'owner@exa mple.com',
      'owner()@example.com',
      'owner,@example.com',
      'owner;tag@example.com',
      'owner<>@example.com',
      'owner[tag]@example.com',
    ]) {
      expect(contactSupportsPermissionChannel({ ...contact, business_email: email }, 'email')).toBe(false);
    }
    expect(contactSupportsPermissionChannel({ ...contact, business_email: 'x'.repeat(250)+'@example.test' }, 'email')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, business_phone: null }, 'whatsapp')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, business_phone: 'abc1234567' }, 'phone')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, business_phone: '123456' }, 'phone')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, business_phone: '1234567890123456' }, 'whatsapp')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: null }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'http://example.com/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://example.com:8443/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://example.com:8080/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://example.com:443/contact' }, 'website_chat')).toBe(true);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://user:pass@example.com/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://127.0.0.1/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://2130706433/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://service.internal/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://business.example.test/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel({ ...contact, public_source_url: 'https://bad_host.example.com/contact' }, 'website_chat')).toBe(false);
    expect(contactSupportsPermissionChannel(undefined, 'email')).toBe(false);
    expect(contactSupportsPermissionChannel(contact, 'email')).toBe(true);
    for (const email of ['owner+tag@example.com', "o'connor@example.com", 'owner/name@example.com']) {
      expect(contactSupportsPermissionChannel({ ...contact, business_email: email }, 'email')).toBe(true);
    }
    expect(contactSupportsPermissionChannel(contact, 'whatsapp')).toBe(true);
    expect(contactSupportsPermissionChannel(contact, 'phone')).toBe(true);
    expect(contactSupportsPermissionChannel(contact, 'website_chat')).toBe(true);
    expect(hasOwnerVerifiedPermissionAttestation({ owner_confirmed_explicit_permission: true })).toBe(true);
  });

  it('revalidates the contact route on the Worker before recording permission', () => {
    expect(worker).toContain("import { contactSupportsPermissionChannel, hasOwnerVerifiedPermissionAttestation } from '../shared/permissions';");
    expect(worker).toContain("const permissionChannel = typeof body.channel === 'string' ? body.channel : '';");
    expect(worker).toContain("if (!contactSupportsPermissionChannel(contact, permissionChannel))");
  });

  it('clarifies that WhatsApp account availability requires separate human verification', () => {
    expect(app).toContain('independently verify that the stored number is an active WhatsApp account');
  });

  it('disables channels in CRM when the selected contact lacks the matching route', () => {
    expect(app).toContain('disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),\'email\')}');
    expect(app).toContain('disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),\'whatsapp\')}');
    expect(app).toContain('disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),\'phone\')}');
    expect(app).toContain('disabled={!contactSupportsPermissionChannel(businessDetail.contacts.find(c=>c.id===permissionForm.contact_id),\'website_chat\')}');
    expect(app).toContain('A phone number or public website alone does not grant permission.');
    expect(app).toContain("const channel=contactSupportsPermissionChannel(contact,permissionForm.channel)?permissionForm.channel:");
    expect(app).toContain("||'';setPermissionForm({...permissionForm,contact_id:e.target.value,channel,owner_confirmed_explicit_permission:false});");
    expect(app).toContain('<option value="">Select an available channel</option>');
    expect(app).toContain('<label>Channel<select required value={permissionForm.channel}');
  });
});
