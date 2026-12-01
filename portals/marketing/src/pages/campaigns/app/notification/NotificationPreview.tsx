import { useState } from 'react';
import { Avatar, Box, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography, type SxProps, type Theme } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { PlatformIcons, SectionCard } from '@duncit/ui';
import { CAMPAIGN_DEVICES } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { deviceLabel } from '../../labels';
import type { CampaignDevice } from '../../queries';
import type { NotificationContent } from '../queries';

interface Props {
  content: NotificationContent;
  devices: readonly CampaignDevice[];
}

const CLAMP = { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' } as const;
const THUMBNAIL: SxProps<Theme> = { width: (theme) => theme.spacing(6), aspectRatio: '1', objectFit: 'cover', borderRadius: 1, flexShrink: 0 };
const BANNER: SxProps<Theme> = { display: 'block', width: '100%', aspectRatio: '2', objectFit: 'cover', borderRadius: 1 };

function Mark() {
  return (
    <Avatar aria-hidden variant="rounded" sx={{ width: 'auto', height: 'auto', p: 0.5, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
      <NotificationsIcon fontSize="small" />
    </Avatar>
  );
}

/** Its title over its message, or what stands there until they are written. */
function Words({ content }: Readonly<{ content: NotificationContent }>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="subtitle2" component="p" sx={CLAMP}>
        {content.title || t('marketing.campaigns.notification.noTitle')}
      </Typography>
      <Typography variant="body2" sx={CLAMP}>
        {content.body || t('marketing.campaigns.notification.noMessage')}
      </Typography>
    </Box>
  );
}

/** The push on a locked screen. iOS puts the picture beside the words, the others under them. */
function Push({ content, device }: Readonly<{ content: NotificationContent; device: CampaignDevice }>) {
  const { t } = useTranslation();
  const beside = device === 'IOS';
  const picture = content.image_url && <Box component="img" src={content.image_url} alt={t('marketing.campaigns.app.pictureAlt')} sx={beside ? THUMBNAIL : BANNER} />;
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 3 }} data-testid={`push-on-${device}`}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Mark />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {`${t('marketing.occasions.preview.appName')} · ${t('marketing.campaigns.notification.now')}`}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Words content={content} />
          {beside && picture}
        </Stack>
        {!beside && picture}
      </Stack>
    </Paper>
  );
}

/** Its row in a member's notifications, the same on every device. */
function InboxRow({ content }: Readonly<{ content: NotificationContent }>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }} data-testid="inbox-row">
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Mark />
        <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
          <Words content={content} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.campaigns.notification.now')}
          </Typography>
        </Stack>
        {content.link_url && <ChevronRightIcon aria-hidden fontSize="small" />}
      </Stack>
    </Paper>
  );
}

/** How a notification looks: the push on the device that is picked, and the row it leaves in their notifications. */
export default function NotificationPreview({ content, devices }: Readonly<Props>) {
  const { t } = useTranslation();
  const shown = CAMPAIGN_DEVICES.filter((device) => devices.length === 0 || devices.includes(device));
  const [picked, setPicked] = useState<CampaignDevice | null>(null);
  const device = shown.find((one) => one === picked) ?? shown[0];

  return (
    <SectionCard
      title={t('marketing.campaigns.app.preview')}
      action={
        <ToggleButtonGroup exclusive size="small" value={device} onChange={(_event, next: CampaignDevice | null) => setPicked(next ?? device)} aria-label={t('marketing.campaigns.email.previewOn')}>
          {shown.map((one) => (
            <ToggleButton key={one} value={one} aria-label={deviceLabel(t, one)}>
              <Box component="span" aria-hidden sx={{ display: 'inline-flex' }}>
                <PlatformIcons platforms={[one]} />
              </Box>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      }
    >
      <Stack spacing={2}>
        <Stack spacing={0.75}>
          <Typography variant="subtitle2" component="h3">
            {t('marketing.campaigns.notification.lockScreen')}
          </Typography>
          {content.silent ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.campaigns.notification.noPush')}
            </Typography>
          ) : (
            <Push content={content} device={device} />
          )}
        </Stack>
        <Stack spacing={0.75}>
          <Typography variant="subtitle2" component="h3">
            {t('marketing.campaigns.notification.inbox')}
          </Typography>
          <InboxRow content={content} />
        </Stack>
      </Stack>
    </SectionCard>
  );
}
