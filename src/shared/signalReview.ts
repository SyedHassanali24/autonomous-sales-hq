import { leadPriority, scoreLead, hasCompleteLeadEvidence, type LeadEvidence } from './scoring';
import type { LeadSignals } from './domain';

export type LeadScoreReviewRecord = {
  id: string;
  business_id: string;
  business_name: string;
  score: number;
  priority: string;
  factors_json: string;
};

export type SignalReviewItem = {
  score_record_id: string;
  business_id: string;
  business_name: string;
  stored_score: number;
  stored_priority: string;
  calculated_score: number | null;
  calculated_priority: 'high' | 'medium' | 'low' | null;
  evidence_factor_count: number;
  evidence_complete: boolean;
  score_consistent: boolean | null;
  priority_consistent: boolean | null;
  review_status: 'consistent' | 'needs_manual_review' | 'incomplete_evidence' | 'invalid_factors';
  notes: string[];
};

const FACTOR_KEYS: (keyof LeadSignals)[] = [
  'needFit', 'businessPotential', 'digitalGap', 'contactability', 'marketFit',
];

function parseFactors(value: string): { scores: LeadSignals | null; evidence: LeadEvidence | null } {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { scores: null, evidence: null };
    const record = parsed as Record<string, unknown>;
    const scoresValue = record.scores;
    if (!scoresValue || typeof scoresValue !== 'object' || Array.isArray(scoresValue)) return { scores: null, evidence: null };
    const scoreRecord = scoresValue as Record<string, unknown>;
    const validScores = FACTOR_KEYS.every((key) =>
      typeof scoreRecord[key] === 'number' &&
      Number.isFinite(scoreRecord[key]) &&
      Number(scoreRecord[key]) >= 0 &&
      Number(scoreRecord[key]) <= 100
    );
    if (!validScores) return { scores: null, evidence: null };
    return {
      scores: Object.fromEntries(FACTOR_KEYS.map(key => [key, Number(scoreRecord[key])])) as unknown as LeadSignals,
      evidence: hasCompleteLeadEvidence(record.evidence) ? record.evidence : null,
    };
  } catch {
    return { scores: null, evidence: null };
  }
}

/**
 * Re-checks only existing SIGNAL snapshots. It never saves a new score,
 * changes business priority, or interprets the evidence as verified buying intent.
 */
export function buildSignalReview(records: LeadScoreReviewRecord[], generatedAt: string) {
  const items: SignalReviewItem[] = records.map(record => {
    const parsed = parseFactors(record.factors_json);
    const evidence = parsed.evidence;
    const evidenceFactorCount = evidence
      ? FACTOR_KEYS.length
      : (() => {
          try {
            const raw = JSON.parse(record.factors_json) as Record<string, unknown>;
            const value = raw && typeof raw === 'object' ? raw.evidence : null;
            if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
            return FACTOR_KEYS.filter(key => typeof (value as Record<string, unknown>)[key] === 'string'
              && String((value as Record<string, unknown>)[key]).trim().length >= 8
              && String((value as Record<string, unknown>)[key]).trim().length <= 1000).length;
          } catch { return 0; }
        })();

    if (!parsed.scores) {
      return {
        score_record_id:record.id,
        business_id:record.business_id,
        business_name:record.business_name,
        stored_score:record.score,
        stored_priority:record.priority,
        calculated_score:null,
        calculated_priority:null,
        evidence_factor_count:evidenceFactorCount,
        evidence_complete:false,
        score_consistent:null,
        priority_consistent:null,
        review_status:'invalid_factors' as const,
        notes:['Stored factor values are missing or invalid; a human should inspect the saved score record.'],
      };
    }

    const calculatedScore=scoreLead(parsed.scores);
    const calculatedPriority=leadPriority(calculatedScore);
    const scoreConsistent=record.score===calculatedScore;
    const priorityConsistent=record.priority===calculatedPriority;

    if (!evidence) {
      return {
        score_record_id:record.id,
        business_id:record.business_id,
        business_name:record.business_name,
        stored_score:record.score,
        stored_priority:record.priority,
        calculated_score:calculatedScore,
        calculated_priority:calculatedPriority,
        evidence_factor_count:evidenceFactorCount,
        evidence_complete:false,
        score_consistent:scoreConsistent,
        priority_consistent:priorityConsistent,
        review_status:'incomplete_evidence' as const,
        notes:['One or more score factors do not have a complete user-entered evidence note.','Evidence notes are not independently verified.'],
      };
    }

    const consistent=scoreConsistent&&priorityConsistent;
    return {
      score_record_id:record.id,
      business_id:record.business_id,
      business_name:record.business_name,
      stored_score:record.score,
      stored_priority:record.priority,
      calculated_score:calculatedScore,
      calculated_priority:calculatedPriority,
      evidence_factor_count:evidenceFactorCount,
      evidence_complete:true,
      score_consistent:scoreConsistent,
      priority_consistent:priorityConsistent,
      review_status:consistent?'consistent' as const:'needs_manual_review' as const,
      notes:[
        'This is a mathematical consistency check only; it does not verify the underlying evidence.',
        'A contactability score is not marketing permission or customer consent.',
        'The score is not a verified buying-intent assessment.',
      ],
    };
  });

  return {
    agent:'SIGNAL',
    mode:'read_only',
    generated_at:generatedAt,
    total:items.length,
    consistent:items.filter(item=>item.review_status==='consistent').length,
    needs_manual_review:items.filter(item=>item.review_status==='needs_manual_review').length,
    incomplete_evidence:items.filter(item=>item.review_status==='incomplete_evidence').length,
    invalid_factors:items.filter(item=>item.review_status==='invalid_factors').length,
    items,
    notes:[
      'Existing stored scores only; no score or CRM priority is created or updated.',
      'Scores are calculated from user-entered values, and evidence notes are not independently verified.',
      'Contactability is not consent; this review does not establish buying intent.',
    ],
  };
}
