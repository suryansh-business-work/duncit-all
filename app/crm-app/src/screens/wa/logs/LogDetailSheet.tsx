import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { waLogActionKey, waLogActionRuns, waLogLevelView, waLogSourceKey } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { WaLog } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { waWhen } from '@/features/wa/when';
import { CrmAppWaExplainLogDocument, CrmAppWaPauseAllDocument } from '@/graphql/waOps';
import { CrmAppWhatsappConnectDocument } from '@/graphql/whatsappGenerator';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { gqlRequest } from '@/services/graphql.client';
import { CodeChip } from '../CodeChip';

const SCOPE = 'crm-app/WaLogs';
/** The note the server leaves when a problem goes away without a person. */
const AUTO_NOTE = 'AUTO';

/** Who closed the log and why; nothing while it is open. */
function handledText(t: Translate, log: WaLog): string | null {
  if (!log.resolved_at) return null;
  const date = waWhen(t, log.resolved_at);
  if (log.resolved_note === AUTO_NOTE)
    return `${t('crmWaGen.logs.handledAuto', { vars: { date } })} ${t('crmWaGen.logs.noteAuto')}`;
  const name = log.resolved_by_name || t('crmWa.common.unknown');
  const by = t('crmWaGen.logs.handledBy', { vars: { name, date } });
  return [by, log.resolved_note].filter(Boolean).join(' ');
}

interface Props {
  log: WaLog;
  onChanged: (log: WaLog) => void;
  onResolve: () => void;
  onClose: () => void;
}

/** One gateway log: what the gateway said, what to do, the button that does it, and AI's explanation. */
export function LogDetailSheet({ log, onChanged, onResolve, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLogs');
  const [status, setStatus] = useState<string | null>(null);
  const handled = handledText(t, log);
  const pausing = log.action === 'PAUSE_SENDING';

  const act = () =>
    run('action', async () => {
      if (pausing) {
        const { waPauseAllBroadcasts: count } = await gqlRequest(CrmAppWaPauseAllDocument, {});
        setStatus(t('crmWaGen.logs.paused', { count }));
        return;
      }
      await gqlRequest(CrmAppWhatsappConnectDocument, {
        restart: true,
        account_id: log.account_id ?? null,
      });
      setStatus(t('crmWaGen.logs.reconnecting'));
    });
  const explain = () =>
    run('explain', async () => {
      const { waExplainGatewayLog } = await gqlRequest(CrmAppWaExplainLogDocument, { id: log.id });
      onChanged(waExplainGatewayLog);
    });

  return (
    <LeadListSheet
      open
      title={log.message}
      onClose={onClose}
      busy={busy !== null}
      testID="wa-log-sheet"
    >
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <CodeChip view={waLogLevelView(log.level)} />
        <Text color="$muted" fontSize="$2">
          {[t(waLogSourceKey(log.source)), log.code].join(' · ')}
        </Text>
      </XStack>
      <Text color="$muted" fontSize="$2">
        {t('crmWaGen.logs.seen', { count: log.count, vars: { date: waWhen(t, log.last_at) } })}
      </Text>
      {handled ? <StatusBox tone="success" message={handled} testID="wa-log-handled" /> : null}
      {error ? <StatusBox tone="danger" message={error} testID="wa-log-error" /> : null}
      {status ? <StatusBox tone="success" message={status} testID="wa-log-status" /> : null}
      <Card title={t('crmWaGen.logs.detail')}>
        <ScrollView horizontal={false} nestedScrollEnabled style={{ maxHeight: 200 }}>
          <Text selectable fontSize="$2">
            {log.detail || t('crmWaGen.logs.noDetail')}
          </Text>
        </ScrollView>
      </Card>
      <Card title={t('crmWaGen.logs.whatToDo')}>
        <Text>{t(waLogActionKey(log.action))}</Text>
        {waLogActionRuns(log.action) ? (
          <DuncitButton
            label={pausing ? t('crmWaGen.logs.runPause') : t('crmWaGen.logs.runReconnect')}
            onPress={() => fireAndForget(act(), logs.crmApp, SCOPE, 'action')}
            loading={busy === 'action'}
            testID="wa-log-action"
          />
        ) : null}
      </Card>
      {log.ai_advice ? (
        <Card title={t('crmWaGen.logs.aiTitle')} testID="wa-log-advice">
          <Text selectable>{log.ai_advice}</Text>
        </Card>
      ) : null}
      <YStack gap="$2">
        <DuncitButton
          label={log.ai_advice ? t('crmWaGen.logs.explainAgain') : t('crmWaGen.logs.explain')}
          onPress={() => fireAndForget(explain(), logs.crmApp, SCOPE, 'explain')}
          variant="outline"
          loading={busy === 'explain'}
          fullWidth
          testID="wa-log-explain"
        />
        {log.resolved_at ? null : (
          <DuncitButton
            label={t('crmWaGen.logs.resolve')}
            onPress={onResolve}
            fullWidth
            testID="wa-log-resolve"
          />
        )}
      </YStack>
    </LeadListSheet>
  );
}
