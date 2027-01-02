import { Text, XStack } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog';
import { CategoryCascadeRows } from '@/components/search/CategoryCascadeRows';
import type { SearchCategory } from '@/hooks/useSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  open: boolean;
  /** The whole active category tree. */
  categories: SearchCategory[];
  categoryId: string;
  onClose: () => void;
  onSelect: (categoryId: string) => void;
}

interface ButtonProps {
  testID: string;
  label: string;
  primary?: boolean;
  onPress: () => void;
}

function FooterButton({ testID, label, primary = false, onPress }: Readonly<ButtonProps>) {
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      flex={1}
      height={52}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      backgroundColor={primary ? '$primary' : '$soft'}
      pressStyle={PRESS_STYLE.control}
    >
      <Text fontSize={15} fontWeight="600" color={primary ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

/** Bottom-sheet category filter, mirroring mWeb's Filter sheet. {@link DuncitDialog}
 * caps it against the live window and keeps the buttons pinned. */
export function SearchFilterSheet({
  open,
  categories,
  categoryId,
  onClose,
  onSelect,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="search-filter-sheet"
      title={t('mweb.search.filterByCategory')}
      closeLabel={t('mweb.common.close')}
      footer={
        <XStack gap={8}>
          <FooterButton
            testID="search-filter-reset"
            label={t('mweb.common.resetFilters')}
            onPress={() => onSelect('')}
          />
          <FooterButton
            testID="search-filter-apply"
            label={t('mweb.common.applyFilters')}
            primary
            onPress={onClose}
          />
        </XStack>
      }
    >
      {categories.length === 0 ? (
        <Text fontSize={13} color="$muted">
          No categories available yet.
        </Text>
      ) : (
        <CategoryCascadeRows categories={categories} categoryId={categoryId} onSelect={onSelect} />
      )}
    </DuncitDialog>
  );
}
