import { useMemo } from 'react';
import { useController } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { crmParseDynamicValues } from '@duncit/utils';

import { RetryNote } from '@/components/RetryNote';
import { StateView } from '@/components/StateView';
import { CrmAppLeadDynamicFieldsDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadKind } from '@/features/leads/leadKinds';
import { DynamicCell, type DynamicFieldDef } from './DynamicCell';
import { textOf, type LeadFieldProps } from './fieldProps';

const KIND_LABEL: Record<LeadKind, string> = {
  VENUE_LEAD: 'crm.common.venue',
  HOST_LEAD: 'crm.common.host',
  ECOMM_LEAD: 'crm.common.ecomm',
  CREATOR_LEAD: 'crm.common.creator',
  COMMUNITY_LEAD: 'crm.common.community',
};

/**
 * Custom Fields: the admin-defined fields this lead kind shows (CRM › Settings ›
 * Dynamic Fields). Their values are one JSON map on the lead; a value of a
 * field that is not shown here stays in it.
 */
export function DynamicControl({ kind, control, field }: Readonly<LeadFieldProps<'dynamic'>>) {
  const { t } = useTranslation();
  const values = useController({ control, name: field.name as never });
  const variables = useMemo(() => ({ entity: kind }), [kind]);
  const query = useGqlQuery(CrmAppLeadDynamicFieldsDocument, variables, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  const stored = textOf(values.field.value);
  const map = useMemo(() => crmParseDynamicValues(stored), [stored]);
  const fields: readonly DynamicFieldDef[] = query.data?.crmDynamicFields ?? [];

  if (!query.data) {
    return (
      <YStack>
        <StateView loading={query.loading} inline />
        <RetryNote error={query.error} onRetry={query.refetch} testID="lead-dynamic-failed" />
      </YStack>
    );
  }
  if (fields.length === 0) {
    return (
      <Text color="$muted" testID="lead-dynamic-empty">
        {t('crm.forms.noDynamicFields', { vars: { kind: t(KIND_LABEL[kind]) } })}
      </Text>
    );
  }
  return (
    <YStack gap="$3">
      {fields.map((def) => (
        <DynamicCell
          key={def.id}
          field={def}
          value={map[def.name]}
          onChange={(next) => values.field.onChange(JSON.stringify({ ...map, [def.name]: next }))}
          testID={`lead-dynamic-${def.name}`}
        />
      ))}
      <Text color="$muted" fontSize="$2">
        {t('crm.forms.dynamicFieldsNote')}
      </Text>
    </YStack>
  );
}
