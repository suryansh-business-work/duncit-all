import { DetailsDrawer as SharedDetailsDrawer, type DetailsDrawerProps } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

/** The shared row-details drawer with this console's own close-button name. */
export default function DetailsDrawer(props: Readonly<Omit<DetailsDrawerProps, 'closeLabel'>>) {
  const { t } = useTranslation();
  return <SharedDetailsDrawer {...props} closeLabel={t('uploads.common.closeDetails')} />;
}
