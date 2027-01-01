import { describe, expect, it } from 'vitest';
import { buildJourneyPlan } from '../src/shared/clientJourney';

describe('Client Journey draft solution plan', () => {
  it('suggests website scope without promising a finished build', () => {
    const plan = buildJourneyPlan('I need a professional website');
    expect(plan.service).toBe('Website Launch & Conversion Setup');
    expect(plan.deliverables).toContain('Responsive website concept');
    expect(plan.reviewNotes.join(' ')).toContain('final quotation');
  });

  it('suggests SEO foundations and explicitly avoids ranking guarantees', () => {
    const plan = buildJourneyPlan('I want more enquiries from Google');
    expect(plan.service).toBe('SEO Foundations & Local Visibility');
    expect(plan.reviewNotes.join(' ')).toContain('No ranking position');
  });

  it('routes chatbot requests to a human-handoff-aware plan', () => {
    const plan = buildJourneyPlan('I want to answer customer questions automatically');
    expect(plan.service).toBe('Business AI Assistant & Customer Handoff');
    expect(plan.deliverables.join(' ')).toContain('escalation rules');
  });

  it('includes rights and format checks for creative work', () => {
    const plan = buildJourneyPlan('I need better branding or graphics');
    expect(plan.service).toBe('Brand Identity & Creative Assets');
    expect(plan.reviewNotes.join(' ')).toContain('usage rights');
  });

  it('requires separate authorization for live payment integrations', () => {
    const plan = buildJourneyPlan('I want to sell products online');
    expect(plan.service).toBe('E-commerce Store Setup');
    expect(plan.reviewNotes.join(' ')).toContain('separate client authorization');
  });

  it('uses a discovery-first fallback for uncertain goals', () => {
    const plan = buildJourneyPlan('I am not sure — help me decide');
    expect(plan.service).toBe('Business Discovery & Growth Roadmap');
    expect(plan.reviewNotes.join(' ')).toContain('human discovery review');
  });
});
