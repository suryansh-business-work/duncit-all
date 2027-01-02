import { Text, XStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  testID: string;
}

/** Previous / "Page 2 of 5" / Next under a Brand Studio list — nothing for a single page. */
export function DeskPager({ page, pages, onPage, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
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
      <Text fontSize={13} fontWeight="700" color="$color" testID={`${testID}-page-of`}>
        {t('mweb.brandOrders.pageOf', { vars: { page, pages } })}
      </Text>
      <DuncitButton
        label={t('mweb.brandOrders.nextPage')}
        variant="ghost"
        size="sm"
        disabled={page >= pages}
        testID={`${testID}-next`}
        onPress={() => onPage(page + 1)}
      />
    </XStack>
  );
}
