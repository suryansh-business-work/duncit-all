import { Alert, AlertTitle } from '@mui/material';
import { ownPublicPageNoticeKey, type PublicPageKind } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * The note an owner reads on their own public page: this is what visitors
 * see, and why the page's own actions (ordering, paying, requesting an event)
 * are not offered to them. Native twin: public-page/OwnPublicPageNotice.
 */
export default function OwnPublicPageNotice({ kind }: Readonly<{ kind: PublicPageKind }>) {
  const { t } = useTranslation();
  return (
    <Alert severity="info" data-testid="own-public-page-notice">
      <AlertTitle>{t('publicPage.owner.title')}</AlertTitle>
      {t(ownPublicPageNoticeKey(kind))}
    </Alert>
  );
}
