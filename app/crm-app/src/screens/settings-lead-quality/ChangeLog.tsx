import { useMemo } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_QUALITY_CHANGE_KIND_KEY, crmKeyOr } from '@duncit/utils';

import type { ListField } from '@/components/list-controls';
import { SURFACE } from '@/components/surface';
import { displayDateTime } from '@/features/reminders/reminderTime';
import type { CrmAppLeadQualitySettingsHistoryDocument } from '@/graphql/leadQualitySettings';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { HistorySection } from './HistorySection';

type Change = ResultOf<
  typeof CrmAppLeadQualitySettingsHistoryDocument
>['crmLeadQualitySettingsHistory'][number];

interface Props {
  changes: readonly Change[];
  loading: boolean;
  error: string | null;
}

const searchOf = (row: Change) =>
  `${row.kind} ${row.config_version ?? ''} ${row.actor.name} ${row.note}`;

const NEWEST_FIRST = { field: 'created_at', dir: 'desc' } as const;

const kindText = (t: Translate, kind: string) =>
  t(crmKeyOr(CRM_QUALITY_CHANGE_KIND_KEY, kind, 'crm.leadQualitySettings.kindOther'));

/** The portal's change log columns (ChangeLogTable). */
const changeFields = (t: Translate): ListField[] => [
  { field: 'created_at', label: t('crm.leadQualitySettings.colWhen'), type: 'date' },
  {
    field: 'kind',
    label: t('crm.leadQualitySettings.colChange'),
    type: 'enum',
    options: Object.keys(CRM_QUALITY_CHANGE_KIND_KEY).map((value) => ({
      value,
      label: kindText(t, value),
    })),
  },
  { field: 'config_version', label: t('crm.leadQualitySettings.colVersion'), type: 'number' },
  { field: 'actor.name', label: t('crm.leadQualitySettings.colBy'), type: 'text' },
  { field: 'note', label: t('crm.leadQualitySettings.colNote'), type: 'text' },
];

/** Drafts saved, versions published and drafts discarded for the lead type, newest first. */
export function ChangeLog({ changes, loading, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const fields = useMemo(() => changeFields(t), [t]);
  const dash = t('crmApp.common.dash');
  const field = (key: string, value: string | number) =>
    t('shell.a11y.fieldOf', { vars: { field: t(key), name: value } });
  const renderRow = (row: Change) => (
    <YStack key={row.id} {...SURFACE} gap="$1" testID={`lead-quality-change-${row.id}`}>
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <Text flex={1} fontWeight="700">
          {kindText(t, row.kind)}
        </Text>
        <Text color="$muted" fontSize="$2">
          {displayDateTime(row.created_at) || dash}
        </Text>
      </XStack>
      <Text color="$muted" fontSize="$2">
        {field('crm.leadQualitySettings.colVersion', row.config_version ?? dash)}
      </Text>
      <Text color="$muted" fontSize="$2">
        {field('crm.leadQualitySettings.colBy', row.actor.name || dash)}
      </Text>
      <Text color="$muted" fontSize="$2">
        {field('crm.leadQualitySettings.colNote', row.note || dash)}
      </Text>
    </YStack>
  );
  return (
    <HistorySection
      title={t('crm.leadQualitySettings.changesTitle')}
      searchLabel={t('crm.leadQualitySettings.changesSearch')}
      emptyLabel={t('crm.leadQualitySettings.changesEmpty')}
      id="crm-lead-quality-change-log"
      rows={changes}
      fields={fields}
      values={{ kind: (row) => kindText(t, row.kind) }}
      defaultSort={NEWEST_FIRST}
      loading={loading}
      error={error}
      searchOf={searchOf}
      renderRow={renderRow}
      testID="lead-quality-change-log"
    />
  );
}
