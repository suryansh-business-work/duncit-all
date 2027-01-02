import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import type { AutoPodLabels } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { MyHostCategoriesForAutoPodDocument } from '@/graphql/auto-pods';
import { graphqlRequest } from '@/services/graphql.client';

interface Props {
  /** The chosen sub-category id, or '' for all of the host's categories. */
  value: string;
  onChange: (subCategoryId: string) => void;
  labels: AutoPodLabels;
}

/** One choice: the sub-category id and its "Super › Category › Sub" path. */
type CategoryOption = readonly [string, string];

interface HostCategory {
  sub_category_id?: string | null;
  sub_category_name: string;
  category_name: string;
  super_category_name: string;
}

/** "Super › Category › Sub" — the same path the host-apply screens print. */
const pathOf = (row: HostCategory) =>
  [row.super_category_name, row.category_name, row.sub_category_name].filter(Boolean).join(' › ');

/**
 * The host queue's category filter: a pill that opens the sub-categories THIS
 * host is approved in, and nothing else — the server offers a host only those
 * anyway, so the list is the host's own approvals, not the whole tree. "All my
 * categories" is the first chip and the default.
 *
 * The Tamagui twin of `@duncit/auto-pods`' `AutoPodCategoryFilter` pill (rule
 * 27): a chip sheet over the same query, in place of the MUI menu.
 */
export function AutoPodCategoryChips({ value, onChange, labels }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    graphqlRequest(MyHostCategoriesForAutoPodDocument, undefined, { auth: true })
      .then((res) => {
        if (!active) return;
        const rows = res.myHost?.host_categories ?? [];
        setCategories(
          rows.flatMap((row): CategoryOption[] =>
            row.sub_category_id ? [[row.sub_category_id, pathOf(row)]] : [],
          ),
        );
      })
      .catch(() => undefined)
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, []);

  const options: CategoryOption[] = [['', labels.allCategories], ...categories];
  const none = loaded && categories.length === 0;
  const picked = categories.find(([id]) => id === value)?.[1] ?? labels.allCategories;

  return (
    <>
      <DuncitButton
        testID="auto-pods-category-open"
        label={picked}
        accessibilityLabel={`${labels.categoryLabel}: ${picked}`}
        variant="soft"
        tone="neutral"
        loading={!loaded}
        disabled={none}
        iconAfter={<MaterialIcons name="keyboard-arrow-down" size={18} color={ink} />}
        onPress={() => setOpen(true)}
      />
      {none ? (
        <Text testID="auto-pods-no-categories" width="100%" fontSize={13} color="$muted">
          {labels.noHostCategories}
        </Text>
      ) : null}
      <DuncitDialog
        open={open}
        onClose={() => setOpen(false)}
        testID="auto-pods-category-sheet"
        title={labels.categoryLabel}
        closeLabel={t('mweb.common.close')}
      >
        <XStack gap={8} flexWrap="wrap" role="radiogroup" testID="auto-pods-category-chips">
          {options.map(([id, label]) => (
            <SelectChip
              key={id || 'all'}
              testID={`auto-pods-category-${id || 'all'}`}
              role="radio"
              label={label}
              selected={value === id}
              onPress={() => {
                setOpen(false);
                onChange(id);
              }}
            />
          ))}
        </XStack>
      </DuncitDialog>
    </>
  );
}
