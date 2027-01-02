import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { NoticeCard } from '@/components/attendance/NoticeCard';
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
    <NoticeCard
      testID="payment-deducted-notice"
      tone="note"
      title={
        days
          ? t('mweb.payment.deductedNoticeDays', { count: days })
          : t('mweb.payment.deductedNotice')
      }
    />
  );
}
