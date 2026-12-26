import { normalizeCredentialFreeHttpsUrl } from './sources';

export type ScoutSourceRecord = {
  id: string;
  name: string;
  source_type: string;
  base_url: string;
  terms_url: string | null;
  access_method: string;
  status: 'under_review' | 'approved' | 'blocked' | string;
  automation_allowed: number;
  adapter_id: string | null;
  adapter_enabled: number;
  rate_limit_per_minute: number;
  daily_limit: number;
  review_notes: string | null;
  approved_by_member_id: string | null;
  reviewed_at: string | null;
};

export function buildScoutSourceReadiness(records:ScoutSourceRecord[],generatedAt:string) {
  const items=records.map(source=>{
    const baseUrlReviewed=normalizeCredentialFreeHttpsUrl(source.base_url)!==null;
    const termsReviewed=normalizeCredentialFreeHttpsUrl(source.terms_url)!==null;
    const automationReady=source.status==='approved' &&
      source.automation_allowed===1 &&
      source.access_method==='documented_api' &&
      Number.isInteger(source.rate_limit_per_minute) && source.rate_limit_per_minute >= 1 && source.rate_limit_per_minute <= 60 &&
      Number.isInteger(source.daily_limit) && source.daily_limit >= 1 && source.daily_limit <= 1000 &&
      baseUrlReviewed &&
      termsReviewed &&
      !!source.reviewed_at &&
      !!source.approved_by_member_id &&
      !!source.review_notes?.trim();
    const state=source.status==='blocked'
      ? 'blocked' as const
      : source.status!=='approved'
        ? 'under_review' as const
        : automationReady
          ? 'approved_automation_ready' as const
          : 'approved_manual_only' as const;
    return {
      id:source.id,
      name:source.name,
      source_type:source.source_type,
      access_method:source.access_method,
      state,
      base_url_recorded:baseUrlReviewed,
      terms_recorded:termsReviewed,
      owner_review_recorded:!!source.approved_by_member_id && !!source.reviewed_at && !!source.review_notes?.trim(),
      // Expose effective readiness, not just the persisted owner toggle.
      automation_allowed:automationReady,
      automation_configured:source.automation_allowed===1,
      adapter_id:source.adapter_id,
      adapter_enabled:source.adapter_enabled===1 && !!source.adapter_id,
      adapter_status:source.adapter_enabled===1 && source.adapter_id ? 'enabled' as const : source.adapter_id ? 'disabled' as const : 'not_configured' as const,
      rate_limit_per_minute:source.rate_limit_per_minute,
      daily_limit:source.daily_limit,
    };
  });
  return {
    agent:'SCOUT',
    mode:'read_only',
    generated_at:generatedAt,
    total_sources:items.length,
    approved_automation_ready:items.filter(item=>item.state==='approved_automation_ready').length,
    adapters_enabled:items.filter(item=>item.adapter_enabled).length,
    approved_manual_only:items.filter(item=>item.state==='approved_manual_only').length,
    under_review:items.filter(item=>item.state==='under_review').length,
    blocked:items.filter(item=>item.state==='blocked').length,
    items,
    notes:[
      'This task reads only the saved source registry; it does not fetch source websites or APIs.',
      'Automated discovery requires a credential-free HTTPS base URL and terms URL, a documented API, explicit owner approval, quotas and a review record.',
      'Source approval does not enable an adapter; a separate Owner adapter toggle and the global/role run gates are required.',
      'No lead is discovered or added; no customer is contacted.',
    ],
  };
}
