export const INBOUND_CHANNELS = ['email','whatsapp','phone','in_person','website','other'] as const;
export type InboundChannel = typeof INBOUND_CHANNELS[number];

export type InboundMessageInput = {
  channel: InboundChannel;
  language: string;
  body: string;
  contact_id: string | null;
};

export function validateInboundMessage(input: Record<string, unknown>): InboundMessageInput | null {
  if (typeof input.channel !== 'string' || !INBOUND_CHANNELS.includes(input.channel as InboundChannel)) return null;
  if (typeof input.body !== 'string' || input.body.trim().length < 1 || input.body.trim().length > 4000) return null;
  const language = typeof input.language === 'string' ? input.language.trim() : 'en';
  if (language.length < 2 || language.length > 20 || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(language)) return null;
  const contactId = input.contact_id === undefined || input.contact_id === null || input.contact_id === ''
    ? null
    : typeof input.contact_id === 'string' && input.contact_id.length <= 100 ? input.contact_id : undefined;
  if (contactId === undefined) return null;
  return { channel: input.channel as InboundChannel, language, body: input.body.trim(), contact_id: contactId };
}

/** Handover stays factual: no sentiment, intent, urgency or promises are inferred. */
export function buildRelayHandover(input: { business_name: string; channel: InboundChannel; body: string; recorded_at: string }) {
  return {
    business_name: input.business_name,
    channel: input.channel,
    recorded_at: input.recorded_at,
    customer_message_verbatim: input.body,
    handover_status: 'owner_review_required' as const,
    next_action: 'A human owner or assigned operator must review the message and record any customer-agreed next step.',
    limitations: [
      'This is a verbatim manual record, not an AI interpretation of customer intent.',
      'No reply, notification, task, consent or sales commitment is created.',
    ],
  };
}
