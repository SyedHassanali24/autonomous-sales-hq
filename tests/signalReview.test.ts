import { describe, expect, it } from 'vitest';
import { buildSignalReview, type LeadScoreReviewRecord } from '../src/shared/signalReview';

const scores = {
  needFit:80,
  businessPotential:70,
  digitalGap:90,
  contactability:60,
  marketFit:50,
};
const evidence = {
  needFit:'Discovery note 123',
  businessPotential:'Observed business size',
  digitalGap:'Official menu review',
  contactability:'Owner supplied contact',
  marketFit:'Local market fit',
};
const calculated = Math.round(80*.30+70*.25+90*.20+60*.15+50*.10);

const record = (overrides:Partial<LeadScoreReviewRecord> = {}):LeadScoreReviewRecord => ({
  id:'score-1',
  business_id:'business-1',
  business_name:'Cafe Example',
  score:calculated,
  priority:'medium',
  factors_json:JSON.stringify({scores,evidence}),
  ...overrides,
});

describe('SIGNAL read-only score review', () => {
  it('confirms an internally consistent stored score without changing it', () => {
    const report=buildSignalReview([record()], '2026-12-16T10:00:00.000Z');
    expect(report).toMatchObject({agent:'SIGNAL',mode:'read_only',total:1,consistent:1,needs_manual_review:0,incomplete_evidence:0,invalid_factors:0});
    expect(report.items[0]).toMatchObject({
      stored_score:calculated,
      calculated_score:calculated,
      stored_priority:'medium',
      calculated_priority:'medium',
      evidence_factor_count:5,
      evidence_complete:true,
      score_consistent:true,
      priority_consistent:true,
      review_status:'consistent',
    });
  });

  it('flags stored score or priority mismatches for human review', () => {
    const report=buildSignalReview([record({score:99,priority:'high'})], '2026-12-16T10:00:00.000Z');
    expect(report.needs_manual_review).toBe(1);
    expect(report.items[0]).toMatchObject({
      score_consistent:false,
      priority_consistent:false,
      review_status:'needs_manual_review',
    });
  });

  it('flags missing evidence without filling in any evidence', () => {
    const report=buildSignalReview([
      record({factors_json:JSON.stringify({scores,evidence:{...evidence,contactability:'no'}})}),
    ], '2026-12-16T10:00:00.000Z');
    expect(report.incomplete_evidence).toBe(1);
    expect(report.items[0]).toMatchObject({
      evidence_factor_count:4,
      evidence_complete:false,
      review_status:'incomplete_evidence',
    });
  });

  it('fails closed on malformed or out-of-range factor values', () => {
    const report=buildSignalReview([
      record({factors_json:'not-json'}),
      record({id:'score-2',factors_json:JSON.stringify({scores:{...scores,needFit:140},evidence})}),
    ], '2026-12-16T10:00:00.000Z');
    expect(report.invalid_factors).toBe(2);
    expect(report.items.map(item=>item.review_status)).toEqual(['invalid_factors','invalid_factors']);
  });

  it('does not claim that saved notes verify intent or marketing consent', () => {
    const report=buildSignalReview([record()], '2026-12-16T10:00:00.000Z');
    expect(report.notes.join(' ')).toContain('not independently verified');
    expect(report.notes.join(' ')).toContain('Contactability is not consent');
    expect(report.notes.join(' ')).toContain('no score or CRM priority is created or updated');
  });
});
