import { Link, Typography } from '@mui/material';

import { NewTabHint } from '../../components/footer/NewTabHint';
import { useStoreT } from '../../i18n';

/** The government's helpline, which a shopper may go to whatever the store decides. */
const HELPLINE_NUMBER = '1915';
const HELPLINE_SITE = 'https://consumerhelpline.gov.in';

export function HelplineNote() {
  const { t } = useStoreT();
  return (
    <Typography color="text.secondary" data-testid="legal-helpline">
      {t('ecommStore.legal.helpline')}{' '}
      <Link href={`tel:${HELPLINE_NUMBER}`}>{HELPLINE_NUMBER}</Link>
      {' · '}
      <Link href={HELPLINE_SITE} target="_blank" rel="noopener noreferrer">
        consumerhelpline.gov.in
        <NewTabHint />
      </Link>
    </Typography>
  );
}
