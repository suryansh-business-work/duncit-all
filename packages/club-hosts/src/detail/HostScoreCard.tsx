import { useContext } from 'react';
import { LinearProgress, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { hostLastPodLabel, scoreColor } from '../hosts/hostDisplay';
import type { ClubHostDetail } from '../types';
import HostSection, { ClubHostAppearanceContext } from './HostSection';

/**
 * This month's Host Performance Score so far, the facts behind it, and the
 * finished months the monthly job has snapshotted (oldest first).
 */
export default function HostScoreCard({ host }: Readonly<{ host: ClubHostDetail }>) {
  const { t } = useTranslation();
  const member = useContext(ClubHostAppearanceContext) === 'member';
  const history = (
    <>
      {host.score_history.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.hosts.historyEmpty')}
        </Typography>
      ) : (
        <List dense disablePadding>
          {host.score_history.map((point) => {
            const month = `${point.period} · ${t('clubAdmin.hosts.scorePercent', { vars: { score: point.score } })}`;
            const pods = t('clubAdmin.hosts.historyRow', { vars: { done: point.completed, target: point.target } });
            return (
              <ListItem
                key={point.period}
                disableGutters
                data-testid={`club-host-history-${point.period}`}
                sx={member ? { justifyContent: 'space-between', gap: 2 } : undefined}
              >
                {/* The member look reads across one line, as native does. */}
                {member ? (
                  <>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>{month}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, textAlign: 'right' }}>{pods}</Typography>
                  </>
                ) : (
                  <ListItemText primary={month} secondary={pods} />
                )}
              </ListItem>
            );
          })}
        </List>
      )}
    </>
  );
  const facts = (
    <>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Typography variant="h4" component="p" sx={{ fontWeight: 900 }}>
          {t('clubAdmin.hosts.scorePercent', { vars: { score: host.score } })}
        </Typography>
        <LinearProgress
          variant="determinate"
          value={host.score}
          color={scoreColor(host.score)}
          sx={{ flex: 1 }}
          aria-label={t('clubAdmin.hosts.scoreAria', { vars: { score: host.score } })}
        />
      </Stack>
      <Typography variant="body2">
        {t('clubAdmin.hosts.scoreCaption', {
          vars: { done: host.completed_this_month, target: host.monthly_target },
        })}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('clubAdmin.hosts.scoreHint')}
      </Typography>
      <Typography variant="body2">
        {t('clubAdmin.hosts.lastPodLine', { vars: { date: hostLastPodLabel(host.last_pod_at, t) } })}
      </Typography>
      <Typography variant="body2">
        {t('clubAdmin.hosts.upcomingLine', { vars: { count: host.upcoming_count } })}
      </Typography>
    </>
  );

  // The member look gives the past months a section of their own, as native does.
  if (member) {
    return (
      <Stack spacing={2.5}>
        <HostSection title={t('clubAdmin.hosts.scoreTitle')} testId="club-host-score">
          {facts}
        </HostSection>
        <HostSection title={t('clubAdmin.hosts.historyTitle')} testId="club-host-history">
          {history}
        </HostSection>
      </Stack>
    );
  }

  return (
    <HostSection title={t('clubAdmin.hosts.scoreTitle')} testId="club-host-score">
      {facts}
      <Typography variant="subtitle2" component="h3">
        {t('clubAdmin.hosts.historyTitle')}
      </Typography>
      {history}
    </HostSection>
  );
}
