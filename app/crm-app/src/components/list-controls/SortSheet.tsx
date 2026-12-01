import { tableFirstSortDir } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import type { ListField, ListSort } from './listFields';

interface Props {
  open: boolean;
  fields: readonly ListField[];
  sort: ListSort | null;
  onChange: (sort: ListSort | null) => void;
  onClose: () => void;
  testID: string;
}

/** The table's sortable headings: pick one and its direction; the list follows at once. */
export function SortSheet({ open, fields, sort, onChange, onClose, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet open={open} title={t('crmApp.leadList.sortBy')} onClose={onClose} testID={testID}>
      <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={t('crmApp.leadList.sortBy')}>
        <SelectChip
          label={t('crmApp.listControls.defaultOrder')}
          selected={sort === null}
          onPress={() => onChange(null)}
          testID={`${testID}-default`}
        />
        {fields.map((field) => (
          <SelectChip
            key={field.field}
            label={field.label}
            selected={sort?.field === field.field}
            onPress={() => {
              if (sort?.field === field.field) return;
              onChange({ field: field.field, dir: tableFirstSortDir(field.type) });
            }}
            testID={`${testID}-${field.field}`}
          />
        ))}
      </XStack>
      {sort ? (
        <YStack gap="$2">
          <Text fontWeight="600">{t('crmApp.leadList.order')}</Text>
          <XStack gap="$2" role="radiogroup" aria-label={t('crmApp.leadList.order')}>
            <SelectChip
              label={t('crmApp.leadList.ascending')}
              selected={sort.dir === 'asc'}
              onPress={() => onChange({ field: sort.field, dir: 'asc' })}
              testID={`${testID}-asc`}
            />
            <SelectChip
              label={t('crmApp.leadList.descending')}
              selected={sort.dir === 'desc'}
              onPress={() => onChange({ field: sort.field, dir: 'desc' })}
              testID={`${testID}-desc`}
            />
          </XStack>
        </YStack>
      ) : null}
    </TabSheet>
  );
}
