import { describe, expect, it } from 'vitest';
import { parsePublicClientIntake } from '../src/shared/publicIntake';

const validInput = {
  goal: 'Get more customer enquiries',
  business_name: 'Harbour Table',
  website_url: 'https://harbour.example.com/menu?campaign=private#top',
  market: 'Karachi, Pakistan',
  target_audience: 'Local families and office teams',
  budget: 'PKR 45,000–60,000',
  timeline: 'Within one month',
  contact_name: 'Ayesha Khan',
  email: 'AYESHA@example.com',
  phone: '',
  consent: true,
  privacy_notice_version: '2026-12-v1',
  company_website: '',
};

describe('public client intake contract', () => {
  it('normalizes a valid enquiry and removes website query and fragment data', () => {
    expect(parsePublicClientIntake(validInput)).toEqual({
      goal: 'Get more customer enquiries',
      business_name: 'Harbour Table',
      website_url: 'https://harbour.example.com/menu',
      market: 'Karachi, Pakistan',
      target_audience: 'Local families and office teams',
      budget: 'PKR 45,000–60,000',
      timeline: 'Within one month',
      contact_name: 'Ayesha Khan',
      email: 'ayesha@example.com',
      phone: null,
      consent: true,
      privacy_notice_version: '2026-12-v1',
    });
  });

  it('requires explicit, versioned consent before accepting an enquiry', () => {
    expect(parsePublicClientIntake({ ...validInput, consent: false })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, consent: 'true' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, privacy_notice_version: '' })).toBeNull();
  });

  it('requires at least one valid contact channel', () => {
    expect(parsePublicClientIntake({ ...validInput, email: '', phone: '' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, email: 'not-an-email' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, email: '', phone: '+92 (300) 123-4567' })?.phone).toBe('+923001234567');
  });

  it('rejects a non-empty honeypot field', () => {
    expect(parsePublicClientIntake({ ...validInput, company_website: 'https://spam.example' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, company_website: 123 })).toBeNull();
  });

  it('rejects local, insecure, credential-bearing and malformed website references', () => {
    for (const website_url of [
      'http://harbour.example',
      'https://localhost',
      'https://localhost.',
      'https://admin.local',
      'https://router.internal',
      'https://service.test',
      'https://service.invalid',
      'https://service.example',
      'https://service.onion',
      'https://127.0.0.1',
      'https://127.1',
      'https://[::1]',
      'https://user:pass@harbour.example.com',
      'not a website',
    ]) {
      expect(parsePublicClientIntake({ ...validInput, website_url })).toBeNull();
    }
  });

  it('allows an omitted optional website, budget and timeline', () => {
    const input = { ...validInput, website_url: '', budget: '', timeline: '' };
    expect(parsePublicClientIntake(input)).toMatchObject({
      website_url: null,
      budget: '',
      timeline: '',
    });
  });

  it('rejects missing, oversized and control-character text fields', () => {
    expect(parsePublicClientIntake({ ...validInput, goal: 'Hi' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, business_name: 'x'.repeat(121) })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, target_audience: 'Audience\u0000details' })).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, contact_name: '' })).toBeNull();
  });

  it('does not accept an array or malformed website value as a record', () => {
    expect(parsePublicClientIntake([] as unknown as Record<string, unknown>)).toBeNull();
    expect(parsePublicClientIntake({ ...validInput, website_url: 123 })).toBeNull();
  });
});
