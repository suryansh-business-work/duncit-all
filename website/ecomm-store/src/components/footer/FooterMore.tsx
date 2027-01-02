import { Link as RouterLink } from 'react-router';
import { Box, Link } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { earnwithUrl } from '../../config/env';
import { isInternalLink, paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { useNavigationData } from '../header/navigation';
import { SmartLink } from '../SmartLink';
import { NewTabHint } from './NewTabHint';

const ROW_SX = { display: 'flex', flexWrap: 'wrap', columnGap: '20px', rowGap: '2px' } as const;

/** Every other page of the store: the legal ones, each pet's shelf, the operator's own pages and links, and how to reach it. */
export function FooterMore() {
  const { t } = useStoreT();
  const { pages, pet_types: pets } = useNavigationData();
  const { support_email: email, footer_links: extra } = useStoreSettings();
  return (
    <Box component="nav" aria-label={t('ecommStore.footer.more')} sx={ROW_SX}>
      <Link component={RouterLink} to={paths.page('about')}>
        {t('ecommStore.pages.about')}
      </Link>
      <Link component={RouterLink} to={paths.page('terms')}>
        {t('ecommStore.pages.terms')}
      </Link>
      <Link component={RouterLink} to={paths.grievance}>
        {t('ecommStore.complaint.title')}
      </Link>
      <Link component={RouterLink} to={paths.legal}>
        {t('ecommStore.legal.title')}
      </Link>
      <Link component={RouterLink} to={paths.howWeOrder}>
        {t('ecommStore.ranking.link')}
      </Link>
      <Link component={RouterLink} to={paths.combos}>
        {t('ecommStore.menu.combos')}
      </Link>
      {pets.map((pet) => (
        <Link key={pet.id} component={RouterLink} to={paths.petType(pet.slug)}>
          {t('ecommStore.menu.shopAllPet', { vars: { pet: pet.name } })}
        </Link>
      ))}
      {pages.map((page) => (
        <Link key={page.id} component={RouterLink} to={paths.page(page.slug)} data-testid={`footer-page-${page.id}`}>
          {page.title}
        </Link>
      ))}
      {email ? <Link href={`mailto:${email}`}>{email}</Link> : null}
      <Link href={earnwithUrl()} target="_blank" rel="noopener noreferrer" data-testid="footer-earn">
        {t('ecommStore.menu.earnWith')}
        <NewTabHint />
      </Link>
      {extra.map((link) => (
        <SmartLink key={`${link.label}-${link.link}`} to={link.link}>
          {link.label}
          {isInternalLink(link.link) ? null : <NewTabHint />}
        </SmartLink>
      ))}
    </Box>
  );
}
