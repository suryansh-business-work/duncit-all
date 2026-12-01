import { memo } from 'react';
import { Text, XStack } from 'tamagui';
import { waLogLevelView, waLogSourceKey } from '@duncit/utils';

import type { WaLog } from '@/features/wa/types';
import { waDay, waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import { CodeChip } from '../CodeChip';
import { SelectableRow } from '../SelectableRow';

interface Props {
  log: WaLog;
  ticked: boolean;
  onToggle: (id: string) => void;
  onOpen: (log: WaLog) => void;
}

/** One gateway log: how bad, where, what happened and how often. */
function LogRowImpl({ log, ticked, onToggle, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const state = log.resolved_at ? t('crmWaGen.logs.handled') : t('crmWaGen.logs.open');
  return (
    <SelectableRow
      name={log.message}
      ticked={ticked}
      onToggle={() => onToggle(log.id)}
      onOpen={() => onOpen(log)}
      testID={`wa-log-${log.id}`}
    >
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <CodeChip view={waLogLevelView(log.level)} />
        <Text color="$muted" fontSize="$2">
          {[t(waLogSourceKey(log.source)), state].join(' · ')}
        </Text>
      </XStack>
      <Text fontWeight="600" numberOfLines={3}>
        {log.message}
      </Text>
      <Text color="$muted" fontSize="$2">
        {t('crmWaGen.logs.seen', { count: log.count, vars: { date: waWhen(t, log.last_at) } })}
      </Text>
      <Text color="$muted" fontSize="$2">
        {[
          `${t('crmWaGen.logs.colFirst')}: ${waDay(t, log.first_at)}`,
          `${t('crmWaGen.logs.colCode')}: ${log.code}`,
        ].join(' · ')}
      </Text>
    </SelectableRow>
  );
}

export const LogRow = memo(LogRowImpl);
