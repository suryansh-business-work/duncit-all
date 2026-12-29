import { readContactIdentifier } from '@duncit/forms/schemas';

import type { ContactLookup } from '@/services/auth.service';

/** The one box and its dial code, as the channel and values the server takes. */
export function contactLookupFrom(identifier: string, dialCode: string): ContactLookup {
  const read = readContactIdentifier(identifier, dialCode);
  return {
    channel: read.kind === 'EMAIL' ? 'EMAIL' : 'PHONE',
    email: read.email,
    phoneExtension: dialCode,
    phoneNumber: read.phoneNumber,
  };
}

/** How a contact reads on screen: the address, or the number with its code. */
export function contactLabel(contact: Readonly<ContactLookup>): string {
  return contact.channel === 'EMAIL'
    ? contact.email
    : `${contact.phoneExtension} ${contact.phoneNumber}`;
}
