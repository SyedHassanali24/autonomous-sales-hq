import { describe, expect, it } from 'vitest';
import { createContactFingerprint } from '../src/shared/contactFingerprint';

describe('versioned channel-specific contact fingerprints', () => {
  it('normalizes email casing, compatibility characters and surrounding whitespace', async () => {
    const first=await createContactFingerprint({channel:'email',email:'  Decision-Maker@Example.Test  '});
    const second=await createContactFingerprint({channel:'email',email:'decision-maker@example.test'});
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).toBe(second);
  });

  it('normalizes phone punctuation while preserving its digits and channel scope', async () => {
    const formatted=await createContactFingerprint({channel:'whatsapp',phone:'+92 (300) 123-4567'});
    const digits=await createContactFingerprint({channel:'whatsapp',phone:'923001234567'});
    const phoneChannel=await createContactFingerprint({channel:'phone',phone:'923001234567'});
    expect(formatted).toBe(digits);
    expect(phoneChannel).not.toBe(formatted);
  });

  it('rejects alphabetic or unsupported characters instead of silently stripping them from phone fingerprints', async () => {
    expect(await createContactFingerprint({channel:'phone',phone:'abc923001234567'})).toBeNull();
    expect(await createContactFingerprint({channel:'whatsapp',phone:'92300/1234567'})).toBeNull();
    expect(await createContactFingerprint({channel:'phone',phone:'923012'})).toBeNull();
    expect(await createContactFingerprint({channel:'phone',phone:'9'.repeat(41)})).toBeNull();
  });

  it('normalizes compatibility digits before validating and fingerprinting phone routes', async () => {
    const ascii=await createContactFingerprint({channel:'whatsapp',phone:'+92 (300) 123-4567'});
    const compatibility=await createContactFingerprint({channel:'whatsapp',phone:'+９２ (３００) １２３-４５６７'});
    expect(compatibility).toBe(ascii);
  });

  it('rejects malformed formatted phone numbers before fingerprinting', async () => {
    expect(await createContactFingerprint({channel:'phone',phone:'++923001234567'})).toBeNull();
    expect(await createContactFingerprint({channel:'whatsapp',phone:'92+3001234567'})).toBeNull();
    expect(await createContactFingerprint({channel:'phone',phone:'(92300 1234567'})).toBeNull();
  });

  it('uses a stable contact identifier for website chat and keeps it channel-specific', async () => {
    const first=await createContactFingerprint({channel:'website_chat',contact_id:'contact-123'});
    const same=await createContactFingerprint({channel:'website_chat',contact_id:'contact-123'});
    const other=await createContactFingerprint({channel:'website_chat',contact_id:'contact-456'});
    expect(first).toBe(same);
    expect(first).not.toBe(other);
  });

  it('fails closed for malformed or missing recipient details', async () => {
    expect(await createContactFingerprint({channel:'email',email:'not-an-email'})).toBeNull();
    expect(await createContactFingerprint({channel:'phone',phone:'12345'})).toBeNull();
    expect(await createContactFingerprint({channel:'website_chat',contact_id:''})).toBeNull();
  });

  it('stores only a one-way digest rather than the original contact value', async () => {
    const email='private.person@example.test';
    const fingerprint=await createContactFingerprint({channel:'email',email});
    expect(fingerprint).not.toContain('private');
    expect(fingerprint).not.toContain('@');
    expect(fingerprint).toHaveLength(64);
  });
});
