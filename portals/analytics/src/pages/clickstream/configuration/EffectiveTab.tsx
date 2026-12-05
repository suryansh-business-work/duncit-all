import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard, useDebouncedValue } from '@duncit/ui';
import { asShare } from '../common/format';
import { CLICKSTREAM_PLATFORMS } from '../common/labels';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_EFFECTIVE_CONFIG } from './queries';
import { switchName } from './switch-names';

/** Effective Config: what one platform, version, segment or person would collect right now, every rule applied. */
export default function EffectiveTab() {
  const { t } = useTranslation();
  const [platform, setPlatform] = useState('android');
  const [version, setVersion] = useState('');
  const [segment, setSegment] = useState('');
  const [userId, setUserId] = useState('');
  const appVersion = useDebouncedValue(version.trim(), 400);
  const segmentValue = useDebouncedValue(segment.trim(), 400);
  const user = useDebouncedValue(userId.trim(), 400);
  const { data, loading, error } = useQuery(CLICKSTREAM_EFFECTIVE_CONFIG, {
    variables: { platform, app_version: appVersion || null, segment: segmentValue || null, user_id: user || null },
  });
  const effective = data?.getClickstreamEffectiveConfig;
  return (
    <Stack spacing={2} data-testid="clickstream-effective">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <TextField select size="small" label={t('analytics.clickstream.col.platform')} value={platform} onChange={(event) => setPlatform(event.target.value)} sx={{ minWidth: 160 }}>
          {CLICKSTREAM_PLATFORMS.map((one) => (
            <MenuItem key={one.value} value={one.value}>
              {t(one.label)}
            </MenuItem>
          ))}
        </TextField>
        <TextField size="small" label={t('analytics.clickstream.col.appVersion')} value={version} onChange={(event) => setVersion(event.target.value)} />
        <TextField size="small" label={t('analytics.clickstream.rules.scopeSegment')} value={segment} onChange={(event) => setSegment(event.target.value)} helperText={t('analytics.clickstream.rules.matchSegment')} />
        <TextField size="small" label={t('analytics.clickstream.effective.userId')} value={userId} onChange={(event) => setUserId(event.target.value)} />
      </Stack>
      <QueryState loading={loading && !effective} error={error} testId="clickstream-effective-result">
        {effective && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Chip color={effective.enabled ? 'success' : 'default'} label={t(effective.enabled ? 'analytics.clickstream.effective.collecting' : 'analytics.clickstream.effective.notCollecting')} data-testid="clickstream-effective-enabled" />
              {effective.killed && <Chip color="error" label={t('analytics.clickstream.health.killed')} />}
              <Chip variant="outlined" label={t('analytics.clickstream.effective.sampleRate', { vars: { share: asShare(effective.sample_rate) } })} />
              <Chip variant="outlined" label={t('analytics.clickstream.effective.replayRate', { vars: { share: asShare(effective.replay_sample_rate) } })} />
              <Chip variant="outlined" label={t('analytics.clickstream.health.configVersion', { vars: { version: effective.version } })} />
            </Stack>
            <SectionCard title={t('analytics.clickstream.effective.switches')}>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                {effective.switches.map((one) => (
                  <Chip key={one.key} size="small" color={one.enabled ? 'success' : 'default'} variant={one.enabled ? 'filled' : 'outlined'} label={`${switchName(t, one.key)} · ${one.source}`} />
                ))}
              </Stack>
            </SectionCard>
            <SectionCard title={t('analytics.clickstream.effective.disabledEvents')}>
              <Typography variant="body2">{effective.disabled_events.join(', ') || t('analytics.clickstream.exclusions.none')}</Typography>
            </SectionCard>
            <SectionCard title={t('analytics.clickstream.recording.screens')}>
              <Typography variant="body2">
                {effective.screen_rules.filter((rule) => rule.record).map((rule) => rule.screen).join(', ') || t('analytics.clickstream.exclusions.none')}
              </Typography>
            </SectionCard>
          </Stack>
        )}
      </QueryState>
    </Stack>
  );
}
