import { ownPublicPageNoticeKey, type PublicPageKind } from '@duncit/utils';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * The note an owner reads on their own public page: this is what visitors
 * see, and why the page's own actions (ordering, paying, requesting an event)
 * are not offered to them. Blue, like mWeb's `<Alert severity="info">` twin
 * (components/public-page/OwnPublicPageNotice).
 */
export function OwnPublicPageNotice({ kind }: Readonly<{ kind: PublicPageKind }>) {
  const { t } = useTranslation();
  return (
    <NoticeCard
      tone="note"
      title={t('publicPage.owner.title')}
      body={t(ownPublicPageNoticeKey(kind))}
      testID="own-public-page-notice"
    />
  );
}
