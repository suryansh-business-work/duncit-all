import { useState, type ComponentProps, type JSX } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import PetsIcon from '@mui/icons-material/PetsOutlined';
import StoreIcon from '@mui/icons-material/StorefrontOutlined';
import WorkIcon from '@mui/icons-material/WorkOutlineOutlined';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import PetProfileSection from './PetProfileSection';
import ProfileAboutSection from './ProfileAboutSection';
import UserHostPanel from './UserHostPanel';
import UserVenuePanel from './UserVenuePanel';
import { useTranslation } from '../../i18n/useTranslation';

type Shortcut = 'host' | 'venue' | 'links' | 'pet';

const DISC_SX = {
  width: 52,
  height: 52,
  borderRadius: '50%',
  bgcolor: 'action.hover',
  color: 'primary.main',
  display: 'grid',
  placeItems: 'center',
} as const;

/**
 * The round shortcuts under the badges: Hosting, Venue, Links and the pet. Each
 * opens its panel in a sheet, so links and the pet are still edited from the
 * profile. Native twin: components/profile/ProfileShortcuts.
 */
type ShortcutsMe = ComponentProps<typeof ProfileAboutSection>['me'];

export default function ProfileShortcuts({ me, onSaved }: Readonly<{ me: ShortcutsMe; onSaved: () => void }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Shortcut | null>(null);
  const items: { key: Shortcut; label: string; title: string; icon: JSX.Element }[] = [
    { key: 'host', label: t('mweb.profile.shortcutHosting'), title: t('mweb.profile.userHost'), icon: <WorkIcon /> },
    { key: 'venue', label: t('mweb.profile.shortcutVenue'), title: t('mweb.profile.userVenues'), icon: <StoreIcon /> },
    { key: 'links', label: t('mweb.profile.links'), title: t('mweb.profile.yourProfile'), icon: <LinkIcon /> },
    {
      key: 'pet',
      label: me.pet_profile?.name || t('mweb.profile.shortcutPet'),
      title: t('mweb.profile.petProfile2'),
      icon: <PetsIcon />,
    },
  ];
  const close = () => setOpen(null);

  return (
    <Stack data-testid="profile-shortcuts" direction="row" sx={{ justifyContent: 'space-between', px: 1 }}>
      {items.map((item) => (
        <ButtonBase
          key={item.key}
          data-testid={`profile-shortcut-${item.key}`}
          onClick={() => setOpen(item.key)}
          sx={{ width: 76, flexDirection: 'column', gap: 1, borderRadius: 2 }}
        >
          <Box sx={DISC_SX}>{item.icon}</Box>
          <Typography component="span" sx={{ fontSize: 12, maxWidth: '100%' }} noWrap>
            {item.label}
          </Typography>
        </ButtonBase>
      ))}
      <ResponsiveDialog
        testId="profile-shortcut-sheet"
        open={open !== null}
        onClose={close}
        title={items.find((item) => item.key === open)?.title}
      >
        <Box sx={{ pb: 2 }}>
          {open === 'host' && <UserHostPanel />}
          {open === 'venue' && <UserVenuePanel />}
          {open === 'links' && <ProfileAboutSection me={me} onSaved={onSaved} />}
          {open === 'pet' && <PetProfileSection pet={me.pet_profile} onSaved={onSaved} />}
        </Box>
      </ResponsiveDialog>
    </Stack>
  );
}
