import { useEffect, useState } from 'react';
import { Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';

import { MobileRefundDaysDocument } from '@/graphql/checkout';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

/** What happens to money that was taken, with the refund time Finance has set. Until it loads, no time is promised. */
export function DeductedNotice() {
  const { t } = useTranslation();
  const [days, setDays] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await graphqlRequest(MobileRefundDaysDocument, undefined, { auth: true });
        if (active) setDays(data.publicFinanceSettings.refund_processing_days);
      } catch (error) {
        logs.mobileApp.warn('DeductedNotice', 'load', { error });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <YStack
      padding={12}
      borderRadius={16}
      backgroundColor="$soft"
      testID="payment-deducted-notice"
    >
      <Text fontSize={13} color="$color">
        {days
          ? t('mweb.payment.deductedNoticeDays', { count: days })
          : t('mweb.payment.deductedNotice')}
      </Text>
    </YStack>
  );
}
