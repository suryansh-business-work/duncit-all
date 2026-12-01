import { Alert, Link, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../../../app-builds/queries';

interface Guide {
  steps: readonly string[];
  links: readonly { href: string; key: string }[];
  notTheSameKey: string;
  irreversibleKey: string;
}

/** What only the store's own console can set, in order, with the official pages. */
const GUIDES: Record<AppBuildPlatform, Guide> = {
  ANDROID: {
    steps: [
      'techMobile.googleStep1',
      'techMobile.googleStep2',
      'techMobile.googleStep3',
      'techMobile.googleStep4',
      'techMobile.googleStep5',
      'techMobile.googleStep6',
      'techMobile.googleStep7',
    ],
    links: [
      { href: 'https://play.google.com/work/adminsettings', key: 'techMobile.linkManagedPlay' },
      { href: 'https://play.google.com/console', key: 'techMobile.linkPlayConsole' },
      { href: 'https://support.google.com/work/android/answer/9495634', key: 'techMobile.guideGooglePrivateApps' },
    ],
    notTheSameKey: 'techMobile.googleNotTheSame',
    irreversibleKey: 'techMobile.googleIrreversible',
  },
  IOS: {
    steps: [
      'techMobile.appleStep1',
      'techMobile.appleStep2',
      'techMobile.appleStep3',
      'techMobile.appleStep4',
      'techMobile.appleStep5',
      'techMobile.appleStep6',
      'techMobile.appleStep7',
      'techMobile.appleStep8',
    ],
    links: [
      { href: 'https://business.apple.com', key: 'techMobile.linkAppleBusiness' },
      { href: 'https://appstoreconnect.apple.com', key: 'techMobile.linkAppStoreConnect' },
      {
        href: 'https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/set-distribution-methods',
        key: 'techMobile.linkDistributionMethods',
      },
    ],
    notTheSameKey: 'techMobile.appleNotTheSame',
    irreversibleKey: 'techMobile.appleIrreversible',
  },
};

/** The manual setup, step by step — because neither store lets an API do it, or read whether it was done. */
export default function DistributionGuide({ platform }: Readonly<{ platform: AppBuildPlatform }>) {
  const { t } = useTranslation();
  const guide = GUIDES[platform];
  return (
    <Stack spacing={1.5} data-testid={`distribution-guide-${platform.toLowerCase()}`}>
      <Typography variant="subtitle2" component="h3">
        {t('techMobile.guideTitle')}
      </Typography>
      <List dense disablePadding component="ol" sx={{ pl: 2.5, listStyleType: 'decimal' }}>
        {guide.steps.map((key) => (
          <ListItem key={key} disableGutters sx={{ display: 'list-item', py: 0.25 }}>
            <ListItemText primary={t(key)} />
          </ListItem>
        ))}
      </List>
      <Stack direction="row" useFlexGap sx={{ gap: 2, flexWrap: 'wrap' }}>
        {guide.links.map(({ href, key }) => (
          <Link key={href} href={href} target="_blank" rel="noreferrer">
            {t(key)}
          </Link>
        ))}
      </Stack>
      <Alert severity="info">{t(guide.notTheSameKey)}</Alert>
      <Alert severity="warning">{t(guide.irreversibleKey)}</Alert>
    </Stack>
  );
}
