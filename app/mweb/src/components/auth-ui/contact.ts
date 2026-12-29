import { readContactIdentifier } from '@duncit/forms/schemas';
import type { RecoveryHandoff } from '@duncit/utils';

/**
 * What the one box holds, as the channel and boxes every sign-in, sign-up and
 * recovery call takes.
 */
export function contactFromIdentifier(identifier: string, dialCode: string): RecoveryHandoff {
  const read = readContactIdentifier(identifier, dialCode);
  if (read.kind === 'PHONE') {
    return { channel: 'PHONE', draft: { email: '', extension: dialCode, number: read.phoneNumber } };
  }
  return { channel: 'EMAIL', draft: { email: read.email, extension: dialCode, number: '' } };
}
