import { Link, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { trackingLabel } from '../whatsapp-copy';
import type { MessageLink } from './links';

/** Where a link stands. */
function placeText(t: T, button: string | null): string {
  if (button === null) return t('marketing.campaigns.whatsapp.inText');
  return button ? t('marketing.campaigns.whatsapp.onButton', { vars: { text: button } }) : t('marketing.campaigns.whatsapp.onAButton');
}

interface Props {
  links: readonly MessageLink[];
  /** What is said when there are none. */
  none: string;
}

/** The links of a message, and how much is known of who followed each. */
export default function LinkList({ links, none }: Readonly<Props>) {
  const { t } = useTranslation();
  if (links.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {none}
      </Typography>
    );
  }
  return (
    <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="message-links">
      {links.map(({ key, button, url, tracking }) => (
        <Stack key={key} component="li" direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Link href={url} target="_blank" rel="noreferrer" variant="body2" sx={{ wordBreak: 'break-all' }}>
              {url}
            </Link>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {placeText(t, button)}
            </Typography>
          </Stack>
          <StatusChip status={tracking} colorMap={{ PERSON: 'success' }} label={trackingLabel(t, tracking)} />
        </Stack>
      ))}
    </Stack>
  );
}
