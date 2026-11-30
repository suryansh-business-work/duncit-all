import { Alert, Chip, Grid, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { SocialIntelligence } from './intelligence.queries';

const SUBTLE = { color: 'text.secondary' } as const;
const UNKNOWN = '—';

/** OK: read. NOT_READABLE: Meta does not return the account (personal, private or misspelt). UNAVAILABLE: the API could not be asked. */
const STATUS_KEY: Record<string, string> = {
  OK: 'marketing.socialIntel.statusOk',
  NOT_READABLE: 'marketing.socialIntel.statusNotReadable',
  UNAVAILABLE: 'marketing.socialIntel.statusUnavailable',
};

/** A figure Meta may not send: shown as a dash, never as 0. */
const shown = (value: number | null | undefined) => (value === null || value === undefined ? UNKNOWN : String(value));

/** Who the profile is, where the read came from, why anything is missing, and its engagement figures. */
export default function ProfileSummary({ intel }: Readonly<{ intel: SocialIntelligence }>) {
  const { t } = useTranslation();
  const { profile, engagement, totals } = intel;
  const figures = [
    { key: 'followers', label: t('marketing.socialIntel.followers'), value: shown(profile?.followers) },
    { key: 'posts', label: t('marketing.socialIntel.posts'), value: shown(profile?.media_count) },
    { key: 'rate', label: t('marketing.socialIntel.engagementRate'), value: engagement?.engagement_rate_pct == null ? UNKNOWN : `${engagement.engagement_rate_pct}%` },
    { key: 'likes', label: t('marketing.socialIntel.avgLikes'), value: shown(engagement?.avg_likes) },
    { key: 'comments', label: t('marketing.socialIntel.avgComments'), value: shown(engagement?.avg_comments) },
    { key: 'last90', label: t('marketing.socialIntel.postsLast90'), value: shown(engagement?.posts_last_90_days) },
    { key: 'own', label: t('marketing.socialIntel.ownEvents'), value: shown(totals?.organizer_event_posts) },
    { key: 'promos', label: t('marketing.socialIntel.promotions'), value: shown(totals?.promotion_posts) },
  ];
  return (
    <Stack spacing={1.5} data-testid="social-intel-profile">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="h6" component="h3" sx={{ fontWeight: 700 }}>
          {profile ? `${profile.name} (@${profile.username})` : `@${intel.username}`}
        </Typography>
        <Chip size="small" label={t(STATUS_KEY[intel.status] ?? 'marketing.socialIntel.statusUnavailable')} color={intel.status === 'OK' ? 'success' : 'warning'} data-testid="social-intel-status" />
        {intel.from_cache && <Chip size="small" variant="outlined" label={t('marketing.socialIntel.fromCache')} />}
        {intel.stale && <Chip size="small" color="warning" variant="outlined" label={t('marketing.socialIntel.stale')} />}
      </Stack>
      {intel.fetched_at && (
        <Typography variant="caption" sx={SUBTLE}>
          {t('marketing.socialIntel.readAt', { vars: { date: formatDateTime(intel.fetched_at), handle: intel.via_account?.handle ?? UNKNOWN } })}
        </Typography>
      )}
      {intel.diagnostics.map((d) => (
        <Alert key={d.code} severity={d.retryable ? 'info' : 'warning'} data-testid={`social-intel-diagnostic-${d.code}`}>
          {d.message}
          {d.trace_id ? ` (${t('marketing.socialIntel.traceId', { vars: { id: d.trace_id } })})` : ''}
        </Alert>
      ))}
      {profile?.biography && <Typography variant="body2">{profile.biography}</Typography>}
      {profile && (
        <Grid container spacing={1.5}>
          {figures.map((figure) => (
            <Grid key={figure.key} size={{ xs: 6, sm: 3 }}>
              <Typography variant="caption" sx={SUBTLE}>
                {figure.label}
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }} data-testid={`social-intel-figure-${figure.key}`}>
                {figure.value}
              </Typography>
            </Grid>
          ))}
        </Grid>
      )}
      {engagement && engagement.anomalies.length > 0 && (
        <Alert severity="warning">{t('marketing.socialIntel.anomalies', { vars: { list: engagement.anomalies.join(', ') } })}</Alert>
      )}
    </Stack>
  );
}
