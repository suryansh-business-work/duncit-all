import { Box, Card, CardContent, Chip, Stack, Typography, type SvgIconProps } from '@mui/material';
import CurrencyRupeeRoundedIcon from '@mui/icons-material/CurrencyRupeeRounded';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { formatDay } from '@duncit/datetime';
import { gigBudgetText, gigPlaceText, type GigJob } from '@duncit/utils';
import GigIconTile from '../GigIconTile';

function Fact({ icon, label, value }: Readonly<{ icon: ComponentType<SvgIconProps>; label: string; value: string }>) {
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
      <GigIconTile icon={icon} size={40} />
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary" component="p">
          {label}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
          {value}
        </Typography>
      </Box>
    </Stack>
  );
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Card elevation={0} sx={{ borderRadius: 3 }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle2" component="h2">
            {title}
          </Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Budget, openings, when and where as a grid, then the roles and the poster's words. */
export default function GigJobFacts({ job }: Readonly<{ job: GigJob }>) {
  const { t } = useTranslation();
  const when = job.event_date ? formatDay(job.event_date.slice(0, 10)) : t('gigJobs.card.noDate');
  const where = [job.location, gigPlaceText(job)].filter(Boolean).join(', ');

  return (
    <>
      <Card elevation={0} sx={{ borderRadius: 3 }}>
        <CardContent>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <Fact
              icon={CurrencyRupeeRoundedIcon}
              label={t('gigJobs.detail.budget')}
              value={gigBudgetText(job.budget) ?? t('gigJobs.card.budgetOpen')}
            />
            <Fact icon={GroupOutlinedIcon} label={t('gigJobs.detail.openings')} value={String(job.openings)} />
            <Fact icon={EventOutlinedIcon} label={t('gigJobs.detail.when')} value={when} />
            <Fact icon={PlaceOutlinedIcon} label={t('gigJobs.detail.where')} value={where} />
          </Box>
        </CardContent>
      </Card>
      <Section title={t('gigJobs.detail.roles')}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {job.roles.map((role) => (
            <Chip key={role} label={role} />
          ))}
        </Stack>
      </Section>
      {job.description && (
        <Section title={t('gigJobs.detail.about')}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
            {job.description}
          </Typography>
        </Section>
      )}
    </>
  );
}
