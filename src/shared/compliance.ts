export interface OutboundPermission {
  consentRecorded: boolean;
  evidenceRef: string | null;
  consentCurrent: boolean;
  optedOut: boolean;
  suppressed: boolean;
  ownerApproved: boolean;
}

export function canSendOutbound(permission: OutboundPermission): boolean {
  return permission.consentRecorded
    && Boolean(permission.evidenceRef?.trim())
    && permission.consentCurrent
    && !permission.optedOut
    && !permission.suppressed
    && permission.ownerApproved;
}