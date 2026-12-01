import { Text, YStack } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  name: string;
  eligible: number;
  agreed: boolean;
  /** True when the number's health says to stop sending. */
  stopped: boolean;
  error: string | null;
  onAgree: (agreed: boolean) => void;
}

/** Step 3: what is about to happen, and the person's own word that it is fine. */
export function ConfirmStep({ name, eligible, agreed, stopped, error, onAgree }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$3">
      <Text fontSize="$5">
        {t('crmWaLeads.send.confirmBody', { count: eligible, vars: { name } })}
      </Text>
      <Text color="$muted">{t('crmWaLeads.send.confirmHint')}</Text>
      {stopped ? (
        <StatusBox tone="danger" message={t('crmWaLeads.send.stopped')} testID="wa-send-stopped" />
      ) : null}
      <CheckRow
        checked={agreed}
        onChange={onAgree}
        label={t('crmWaLeads.send.agree')}
        testID="wa-send-agree"
      />
      {error ? <StatusBox tone="danger" message={error} testID="wa-send-error" /> : null}
    </YStack>
  );
}
