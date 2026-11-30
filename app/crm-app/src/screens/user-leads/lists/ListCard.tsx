import { Text, XStack, YStack } from 'tamagui';
import { fromWaFilter } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { filterText } from '@/features/wa-leads/ruleText';
import type { LeadFacets } from '@/features/wa-leads/types';
import type { WaListRow } from '@/features/wa/types';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  list: WaListRow;
  facets: LeadFacets | null;
  onOpen: () => void;
  onSend: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const KIND_KEYS: Readonly<Record<string, string>> = {
  MANUAL: 'crmWaLeads.lists.kindManual',
  SMART: 'crmWaLeads.lists.kindSmart',
  AI: 'crmWaLeads.lists.kindAi',
};

/** One lead list: how its leads are chosen, how many there are, and how many may be written to. */
export function ListCard({ list, facets, onOpen, onSend, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const named = { vars: { name: list.name } };
  const text = list.filter ? filterText(fromWaFilter(list.filter), t, facets) : '';
  return (
    <YStack {...SURFACE} gap="$2" testID={`wa-list-${list.id}`}>
      <XStack gap="$2" alignItems="center">
        <Text flex={1} fontWeight="700" role="heading">
          {list.name}
        </Text>
        <ToneChip label={t(KIND_KEYS[list.kind] ?? 'crmWa.common.unknown')} tone="default" />
      </XStack>
      {list.description ? <Text color="$muted">{list.description}</Text> : null}
      {text ? <Text fontSize="$3">{text}</Text> : null}
      <Text fontWeight="600">{t('crmWaLeads.lists.leads', { count: list.leads_count })}</Text>
      <Text color="$muted" fontSize="$2">
        {t('crmWaLeads.lists.sendable', { count: list.sendable_count })}
      </Text>
      {list.updated_at ? (
        <Text color="$muted" fontSize="$2">
          {t('crmWaLeads.lists.updated', { vars: { date: waWhen(t, list.updated_at) } })}
        </Text>
      ) : null}
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <DuncitButton
          label={t('crmWaLeads.lists.open')}
          accessibilityLabel={t('crmWaLeads.lists.openNamed', named)}
          onPress={onOpen}
          variant="outline"
          size="sm"
          testID={`wa-list-${list.id}-open`}
        />
        <DuncitButton
          label={t('crmWaLeads.bulk.send')}
          accessibilityLabel={t('crmWaLeads.lists.sendNamed', named)}
          onPress={onSend}
          size="sm"
          disabled={list.sendable_count === 0}
          testID={`wa-list-${list.id}-send`}
        />
        <XStack flex={1} justifyContent="flex-end">
          <IconButton
            icon={{ name: 'edit' }}
            label={t('crmWaLeads.lists.editNamed', named)}
            onPress={onEdit}
            testID={`wa-list-${list.id}-edit`}
          />
          <IconButton
            icon={{ name: 'delete' }}
            label={t('crmWaLeads.lists.deleteNamed', named)}
            onPress={onDelete}
            testID={`wa-list-${list.id}-delete`}
          />
        </XStack>
      </XStack>
    </YStack>
  );
}
