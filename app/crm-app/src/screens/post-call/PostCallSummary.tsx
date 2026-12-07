import type { PendingPostCall } from 'crm-telephony';
import { Text } from 'tamagui';

import { Card } from '@/components/Card';
import { formatCallDuration } from '@/features/calls/duration';
import { useTranslation } from '@/hooks/useTranslation';
import type { SaveState } from './postCallSave';

const SAVE_KEYS: Record<SaveState, string> = {
  saving: 'crmApp.postCall.saving',
  saved: 'crmApp.postCall.saved',
  notLogged: 'crmApp.postCall.notLogged',
  retrying: 'crmApp.postCall.retrying',
  off: 'crmApp.postCall.loggingOff',
};

interface Props {
  pending: PendingPostCall | null;
  who: string;
  save: SaveState;
}

/** Who the call was with, how long it lasted, and whether it reached the CRM. */
export function PostCallSummary({ pending, who, save }: Readonly<Props>) {
  const { t } = useTranslation();
  const seconds = pending ? Math.round((pending.endedAt - pending.startedAt) / 1000) : 0;
  const saveTone = save === 'saved' || save === 'saving' ? '$muted' : '$danger';
  return (
    <Card title={t('crmApp.postCall.with', { vars: { name: who } })}>
      {pending?.contactName ? <Text color="$muted">{pending.contactName}</Text> : null}
      <Text>
        {pending?.answered
          ? t('crmApp.postCall.lasted', { vars: { duration: formatCallDuration(seconds) } })
          : t('crmApp.postCall.missed')}
      </Text>
      <Text color={saveTone} aria-live="polite" testID="post-call-save-state">
        {t(SAVE_KEYS[save])}
      </Text>
    </Card>
  );
}
