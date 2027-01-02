import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  testID: string;
}

/**
 * Previous / "Page 2 of 5" / Next under a Brand Studio list — nothing for a
 * single page. The middle label opens a sheet to jump to any page. mWeb twin:
 * brand-studio-shared/DeskPager.
 */
export function DeskPager({ page, pages, onPage, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink, primary } = useThemeColors();
  const [open, setOpen] = useState(false);
  if (pages <= 1) return null;
  const pageOf = (of: number) => t('mweb.brandOrders.pageOf', { vars: { page: of, pages } });
  const numbers = Array.from({ length: pages }, (_, index) => index + 1);
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={8} testID={testID}>
      <DuncitButton
        label={t('mweb.brandOrders.previousPage')}
        variant="ghost"
        size="sm"
        disabled={page <= 1}
        testID={`${testID}-prev`}
        onPress={() => onPage(page - 1)}
      />
      <DuncitButton
        label={pageOf(page)}
        variant="ghost"
        tone="neutral"
        size="sm"
        iconAfter={<MaterialIcons name="expand-more" size={18} color={ink} />}
        testID={`${testID}-page-of`}
        onPress={() => setOpen(true)}
      />
      <DuncitButton
        label={t('mweb.brandOrders.nextPage')}
        variant="ghost"
        size="sm"
        disabled={page >= pages}
        testID={`${testID}-next`}
        onPress={() => onPage(page + 1)}
      />
      <DuncitDialog
        testID={`${testID}-sheet`}
        open={open}
        onClose={() => setOpen(false)}
        title={pageOf(page)}
        closeLabel={t('mweb.common.close')}
      >
        {numbers.map((number) => (
          <XStack
            key={number}
            testID={`${testID}-page-${number}`}
            role="radio"
            tabIndex={0}
            aria-label={pageOf(number)}
            aria-checked={number === page}
            onPress={() => {
              setOpen(false);
              onPage(number);
            }}
            minHeight={52}
            alignItems="center"
            justifyContent="space-between"
            borderBottomWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={15} fontWeight="600" color="$color">
              {pageOf(number)}
            </Text>
            {number === page ? <MaterialIcons name="check" size={20} color={primary} /> : null}
          </XStack>
        ))}
      </DuncitDialog>
    </XStack>
  );
}
