import { Chip, Link, Stack, Tooltip, Typography } from '@mui/material';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import EmailIcon from '@mui/icons-material/Email';
import InstagramIcon from '@mui/icons-material/Instagram';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { foundHow, foundValue } from './labels';
import type { FoundContact, FoundKind } from './types';

const ICONS: Readonly<Record<FoundKind, typeof EmailIcon>> = {
  EMAIL: EmailIcon,
  NUMBER: WhatsAppIcon,
  INSTAGRAM: InstagramIcon,
  ACCOUNT: AccountCircleIcon,
};

/** Where an Instagram handle opens. */
const profileUrl = (handle: string): string => `https://www.instagram.com/${encodeURIComponent(handle)}/`;

/** One found contact. An Instagram opens its profile; every one says how it was found, by pointer, focus and screen reader. */
export function FoundChip({ contact }: Readonly<{ contact: FoundContact }>) {
  const { t } = useTranslation();
  const Icon = ICONS[contact.found];
  const value = foundValue(t, contact);
  const how = foundHow(t, contact);
  const look = { size: 'small', variant: 'outlined', color: 'success', icon: <Icon fontSize="small" />, label: value, 'aria-label': `${value}. ${how}` } as const;
  return (
    <Tooltip title={how}>
      {contact.found === 'INSTAGRAM' ? (
        <Chip {...look} component={Link} underline="none" clickable href={profileUrl(contact.value)} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} />
      ) : (
        <Chip {...look} tabIndex={0} />
      )}
    </Tooltip>
  );
}

/** What the mapping found for one person. */
export default function FoundChips({ contacts }: Readonly<{ contacts?: readonly FoundContact[] | null }>) {
  if (!contacts?.length) {
    return (
      <Typography variant="body2" component="span" sx={{ color: 'text.secondary' }}>
        {EM_DASH}
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {contacts.map((contact) => (
        <FoundChip key={contact.id} contact={contact} />
      ))}
    </Stack>
  );
}
