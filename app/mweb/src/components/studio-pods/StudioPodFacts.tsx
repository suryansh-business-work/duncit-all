import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import StatStrip from '../club-admin/StatStrip';
import { podFillPercent } from './summary';
import type { StudioPod } from './types';

/** One `Label  Value` fact under a row. */
export function PodFact({
  label,
  value,
  testId,
}: Readonly<{ label: string; value: string; testId?: string }>) {
  return (
    <Stack data-testid={testId} direction="row" spacing={0.5} sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        noWrap
        sx={{
          color: "text.secondary",
          fontWeight: 500
        }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ fontWeight: 600 }} noWrap>
        {value}
      </Typography>
    </Stack>
  );
}

/**
 * How full a pod is and what a seat costs. A Club Studio row also carries the
 * door count, and shows its figures in one box.
 */
export default function StudioPodNumbers({
  pod,
  priceLabel,
  testId,
}: Readonly<{ pod: StudioPod; priceLabel: string; testId?: string }>) {
  const { t } = useTranslation();
  const { attendance } = pod;
  const spots = { key: 'spots', label: t('mweb.studioPods.spots'), value: `${pod.attendee_count}/${pod.no_of_spots}` };
  const people = { key: 'people', label: t('mweb.studioPods.people'), value: String(pod.pod_attendees.length) };
  const price = { key: 'price', label: t('mweb.studioPods.ticket'), value: priceLabel };
  const partId = (key: string) => (testId ? `${testId}-${key}` : undefined);

  let figures = (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
      {[spots, people, price].map((fact) => (
        <PodFact key={fact.key} label={fact.label} value={fact.value} testId={partId(fact.key)} />
      ))}
    </Stack>
  );
  if (attendance) {
    const attended = {
      key: 'attended',
      label: t('mweb.studioPods.attended'),
      value: attendance.recorded
        ? [attendance.attended_seats, attendance.booked_seats].join(' / ')
        : t('mweb.studioPods.attendedNone'),
    };
    figures = (
      <StatStrip
        stats={[spots, attended, people, price].map(({ key, label, value }) => ({
          testId: partId(key) ?? `${pod.id}-${key}`,
          label,
          value,
        }))}
      />
    );
  }

  return (
    <>
      <Box>
        <LinearProgress
          variant="determinate"
          value={podFillPercent(pod)}
          sx={{ height: 6, borderRadius: 999 }}
          aria-label={t('mweb.studioPods.spots')}
        />
      </Box>
      {figures}
    </>
  );
}
