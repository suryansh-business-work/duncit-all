import type { MaterialIcons } from '@expo/vector-icons';

import { mailtoUrl, telUrl, whatsappUrl } from '@/utils/pod-pending';

/** The channels a host can be reached on. Any of them may be missing. */
export interface HostContact {
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
}

export interface HostContactLink {
  key: 'email' | 'phone' | 'whatsapp';
  /** What is shown: the address or number as the host entered it. */
  value: string;
  url: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}

/**
 * The channels a host can actually be reached on, in the reading order of the
 * Partners console's contact chips (`@duncit/pod-details` contactLinks): email,
 * phone, WhatsApp. A WhatsApp number with no digits is no channel.
 */
export function hostContactLinks(contact: HostContact): HostContactLink[] {
  const links: HostContactLink[] = [];
  if (contact.email) {
    links.push({
      key: 'email',
      value: contact.email,
      url: mailtoUrl(contact.email),
      icon: 'email',
    });
  }
  if (contact.phone) {
    links.push({ key: 'phone', value: contact.phone, url: telUrl(contact.phone), icon: 'call' });
  }
  const wa = whatsappUrl(contact.whatsapp ?? '');
  if (contact.whatsapp && wa) {
    links.push({ key: 'whatsapp', value: contact.whatsapp, url: wa, icon: 'chat' });
  }
  return links;
}
