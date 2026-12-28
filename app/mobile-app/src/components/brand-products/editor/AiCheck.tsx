import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { AiMonitorGlyph, AiMonitorPill } from '@/components/ai-monitoring';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';

/** What the AI check reads, and what it looks for in each. */
const CHECKS = [
  {
    label: 'partners.listProductsPage.productTitle',
    detail: 'partners.listProductsPage.aiCheckNameDetail',
  },
  {
    label: 'partners.listProductsPage.variantDescriptions',
    detail: 'partners.listProductsPage.aiCheckDescriptionsDetail',
  },
  {
    label: 'partners.listProductsPage.variantImages',
    detail: 'partners.listProductsPage.aiCheckImagesDetail',
  },
] as const;

/** The "AI monitoring" pill beside Submit, and the sheet that explains the check. */
export function AiCheckInfo() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const title = t('partners.listProductsPage.aiCheckTitle');
  return (
    <>
      <AiMonitorPill
        label={t('partners.listProductsPage.aiMonitoring')}
        ariaLabel={title}
        onPress={() => setOpen(true)}
        testID="listing-ai-info"
      />
      <DuncitDialog
        open={open}
        onClose={close}
        testID="listing-ai-dialog"
        title={title}
        closeLabel={t('shell.common.close')}
      >
        <YStack gap={12}>
          <Text fontSize={13} color="$muted">
            {t('partners.listProductsPage.aiCheckIntro')}
          </Text>
          {CHECKS.map(({ label, detail }) => (
            <YStack key={label} gap={2} padding={12} borderRadius={14} backgroundColor="$soft">
              <Text fontSize={14} fontWeight="700" color="$color">
                {t(label)}
              </Text>
              <Text fontSize={12} color="$muted">
                {t(detail)}
              </Text>
            </YStack>
          ))}
          <Text fontSize={12} color="$muted">
            {t('partners.listProductsPage.aiCheckFootnote')}
          </Text>
          <DuncitButton
            label={t('partners.listProductsPage.gotIt')}
            testID="listing-ai-close"
            onPress={close}
          />
        </YStack>
      </DuncitDialog>
    </>
  );
}

/** Said while the check reads the listing. */
export function AiChecking() {
  const { t } = useTranslation();
  return (
    <XStack role="status" alignItems="center" gap={8} testID="listing-ai-checking">
      <AiMonitorGlyph size={22} />
      <Text flex={1} fontSize={13} color="$color">
        {t('partners.listProductsPage.aiChecking')}
      </Text>
    </XStack>
  );
}
