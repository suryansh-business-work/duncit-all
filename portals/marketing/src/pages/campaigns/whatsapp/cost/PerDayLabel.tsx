import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';

/** "People a day", and whose limit it is. */
export default function PerDayLabel() {
  const { t } = useTranslation();
  return (
    <>
      {t('marketing.campaigns.whatsapp.wallet.perDay')}
      <HelpTip title={t('marketing.campaigns.whatsapp.wallet.perDayTip')} label={t('marketing.campaigns.whatsapp.wallet.perDayTip')} />
    </>
  );
}
