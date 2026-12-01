import { useMemo } from 'react';
import { useWatch, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { isEmail } from '@duncit/regex';

import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { EmailStatusBadge } from '@/screens/lead/tabs/contacts/EmailStatusBadge';
import { useEmailStatuses } from '@/screens/lead/tabs/contacts/useEmailStatuses';
import { useDebouncedValue } from '@/screens/lead/tabs/TabsBDebounce';
import type { LeadEmailValues } from './lead-email.types';

/**
 * Who the email goes to, with the address's verification status once it is a
 * complete address — the portal composer's badge; tapping it checks the
 * mailbox now.
 */
export function ToField({ control }: Readonly<{ control: Control<LeadEmailValues> }>) {
  const { t } = useTranslation();
  const to = useWatch({ control, name: 'to' });
  // Looked up once typing pauses, not on every key.
  const address = useDebouncedValue(to.trim());
  const emails = useMemo(() => (isEmail(address) ? [address] : []), [address]);
  const statuses = useEmailStatuses(emails);
  return (
    <YStack gap="$1">
      <TextField
        control={control}
        name="to"
        label={t('crm.compose.toEmail')}
        keyboardType="email-address"
        autoComplete="email"
        testID="compose-to"
      />
      {emails.map((email) => (
        <XStack key={email}>
          <EmailStatusBadge email={email} statuses={statuses} />
        </XStack>
      ))}
      {statuses.error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="compose-verify-error">
          {statuses.error}
        </Text>
      ) : null}
    </YStack>
  );
}
