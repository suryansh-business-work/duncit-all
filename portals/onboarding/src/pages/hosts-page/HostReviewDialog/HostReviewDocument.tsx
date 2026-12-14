import { Link } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  label: string;
  /** The document's switch on the host; off means it is not collected. */
  required?: boolean | null;
  url?: string | null;
}

/** One uploaded identity document, as the reviewer opens it. */
export default function HostReviewDocument({ label, required, url }: Readonly<Props>) {
  const { t } = useTranslation();
  let value = url ? (
    <Link href={url} target="_blank" rel="noopener noreferrer">
      {t('onboarding.hosts.viewDocument')}
    </Link>
  ) : (
    <>—</>
  );
  if (required === false) value = <>{t('onboarding.hosts.documentNotCollected')}</>;

  return <InfoRow variant="inline" labelWidth={120} label={label} value={value} />;
}
