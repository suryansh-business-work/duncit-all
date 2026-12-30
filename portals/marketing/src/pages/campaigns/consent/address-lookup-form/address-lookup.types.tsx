import { z } from 'zod';
import { isEmail, isPhoneE164 } from '@duncit/regex';
import type { T } from '../../labels';
import { CONSENT_CHANNELS, type AskedAddress, type ConsentChannel } from '../queries';

export type AddressLookupValues = AskedAddress;

/** As the server files it: an email in lower case, a number as its digits with the country code. */
export function cleanAddress(channel: ConsentChannel, address: string): string {
  if (channel === 'EMAIL') return address.trim().toLowerCase();
  return address.replace(/[\s()+-]/g, '');
}

const isAddress = (channel: ConsentChannel, address: string): boolean =>
  channel === 'EMAIL' ? isEmail(address) : isPhoneE164(`+${address}`);

export const addressLookupSchema = (t: T) =>
  z
    .object({ channel: z.enum(CONSENT_CHANNELS), address: z.string() })
    .superRefine(({ channel, address }, context) => {
      if (isAddress(channel, cleanAddress(channel, address))) return;
      const message = channel === 'EMAIL' ? t('marketing.campaigns.consent.emailInvalid') : t('marketing.campaigns.consent.whatsappInvalid');
      context.addIssue({ code: 'custom', path: ['address'], message });
    });

export const toAskedAddress = ({ channel, address }: AddressLookupValues): AskedAddress => ({ channel, address: cleanAddress(channel, address) });
