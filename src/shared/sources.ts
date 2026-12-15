export type SourceAccessMethod = 'manual_research' | 'documented_api' | 'owner_provided' | 'manual_import';

export function canAutomateSource(input: {
  accessMethod: SourceAccessMethod;
  status: 'under_review' | 'approved' | 'blocked';
  automationAllowed: boolean;
  termsUrl: string | null;
}): boolean {
  if (input.status !== 'approved' || !input.automationAllowed) return false;
  if (input.accessMethod !== 'documented_api' || !input.termsUrl) return false;
  try {
    return new URL(input.termsUrl).protocol === 'https:';
  } catch {
    return false;
  }
}
