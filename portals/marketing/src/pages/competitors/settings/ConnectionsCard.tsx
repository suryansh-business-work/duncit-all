import { Link as RouterLink } from 'react-router';
import { Chip, Link, Stack, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH, integrationsPath } from '../../../lib/routes';
import type { Settings } from '../types';

type ReadyKey = 'search_ready' | 'instagram_ready' | 'youtube_ready' | 'whatsapp_ready';

/** What each reader needs, and where it is added. WhatsApp is linked in CRM, so it has no page here. */
const NEEDS: readonly { key: ReadyKey; label: string; hint: string; to: string | null }[] = [
  { key: 'search_ready', label: 'marketing.competitors.settings.searchReady', hint: 'marketing.competitors.settings.searchReadyHint', to: integrationsPath('SERPER') },
  { key: 'instagram_ready', label: 'marketing.competitors.settings.instagramReady', hint: 'marketing.competitors.settings.instagramReadyHint', to: SOCIAL_ACCOUNTS_PATH },
  { key: 'youtube_ready', label: 'marketing.competitors.settings.youtubeReady', hint: 'marketing.competitors.settings.youtubeReadyHint', to: SOCIAL_ACCOUNTS_PATH },
  { key: 'whatsapp_ready', label: 'marketing.competitors.settings.whatsappReady', hint: 'marketing.competitors.settings.whatsappReadyHint', to: null },
];

/** What competitors are read through, and whether each is there. */
export default function ConnectionsCard({ settings }: Readonly<{ settings: Settings }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.competitors.settings.connectionsTitle')} subtitle={t('marketing.competitors.settings.connectionsSubtitle')}>
      <Stack spacing={1.25} data-testid="competitor-connections">
        {NEEDS.map(({ key, label, hint, to }) => {
          const ready = settings[key];
          return (
            <Stack key={key} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
              <Chip
                size="small"
                variant="outlined"
                color={ready ? 'success' : 'warning'}
                icon={ready ? <CheckCircleOutlineIcon /> : <ErrorOutlineIcon />}
                label={t(ready ? 'marketing.competitors.settings.ready' : 'marketing.competitors.settings.notReady', { vars: { name: t(label) } })}
              />
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t(hint)}
              </Typography>
              {!ready && to && (
                <Link component={RouterLink} to={to} variant="body2">
                  {t('marketing.competitors.settings.connect', { vars: { name: t(label) } })}
                </Link>
              )}
            </Stack>
          );
        })}
      </Stack>
    </SectionCard>
  );
}
