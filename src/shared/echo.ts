export const ECHO_PERMISSION_PURPOSE = 'customer_requested_service_response';

export type EchoDraftInput = {
  business_name: string;
  contact_name: string | null;
  channel: 'email' | 'whatsapp' | 'phone' | 'website_chat';
  customer_message: string;
};

/** Deterministic internal reply scaffold. It deliberately invents no service, price, promise or delivery date. */
export function buildEchoDraft(input: EchoDraftInput) {
  const greeting = input.contact_name?.trim() ? input.contact_name.trim() : 'there';
  const quotedMessage = input.customer_message.trim();
  const subject = input.channel === 'email' ? 'Re: your message to ' + input.business_name : null;
  const body = [
    'Assalam-o-Alaikum ' + greeting + ',',
    '',
    'Thank you for contacting ' + input.business_name + '. We have received your message:',
    '“' + quotedMessage + '”',
    '',
    'We will review the details you shared and prepare a response relevant to your request.',
    '',
    '[OWNER REVIEW: Add only confirmed service scope, pricing, timeline and terms from an approved offer. Remove this instruction before any use.]',
    '',
    'Regards,',
    input.business_name,
    'Technology that moves your business forward.',
  ].join('\n');
  return {
    subject,
    body,
    status: 'internal_draft_only' as const,
    send_enabled: false as const,
    notes: [
      'Generated from a manually recorded inbound message; the customer text is quoted verbatim.',
      'No service details, price, delivery estimate, discount, availability or commitment has been invented.',
      'Owner must review and edit this draft. No message is sent or queued.',
    ],
  };
}
