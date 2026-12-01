import { Chip, Stack } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import PublicIcon from '@mui/icons-material/Public';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { useTranslation } from '@duncit/shell';
import type { MobileApp } from './queries';

type Audience = MobileApp['audience'];

/** Each application's own glyph, so the two are told apart before a word is read. */
export const AppGlyph = ({ audience }: Readonly<{ audience: Audience }>) =>
  audience === 'PUBLIC' ? <PhoneIphoneIcon color="primary" /> : <VerifiedUserIcon color="primary" />;

/** Who the application is for, on every page that shows it. */
export default function AudienceBadges({ audience }: Readonly<{ audience: Audience }>) {
  const { t } = useTranslation();
  if (audience === 'PUBLIC') {
    return <Chip size="small" color="info" variant="outlined" icon={<PublicIcon />} label={t('techMobile.audiencePublic')} />;
  }
  return (
    <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: 'wrap' }}>
      <Chip size="small" color="warning" icon={<LockIcon />} label={t('techMobile.audienceOrganization')} />
      <Chip size="small" color="warning" variant="outlined" label={t('techMobile.privateDistribution')} />
    </Stack>
  );
}
