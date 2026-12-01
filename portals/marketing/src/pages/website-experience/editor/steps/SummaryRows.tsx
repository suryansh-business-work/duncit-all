import { useFormContext } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { PLACEMENT_LABEL, siteNames } from '../../copy/words';
import type { ExperienceFormValues } from '../../types';
import { componentNames } from '../component-names';

export interface SummaryRow {
  label: string;
  value: string;
}

/** The record in a few lines: its name, its websites, what each system adds, and what is on and where. */
export default function SummaryRows({ rows }: Readonly<{ rows: readonly SummaryRow[] }>) {
  const { t } = useTranslation();
  const { getValues } = useFormContext<ExperienceFormValues>();
  const { name, sites, components } = getValues();
  const names = componentNames(components, t);
  const on = components.filter(({ enabled }) => enabled);

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <InfoRow label={t('shell.common.name')} value={name || EM_DASH} />
        <InfoRow label={t('marketing.websiteExperience.websites')} value={siteNames(t, sites) || EM_DASH} />
        {rows.map(({ label, value }) => (
          <InfoRow key={label} label={label} value={value} />
        ))}
      </Box>
      <Box>
        <Typography variant="subtitle2">{t('marketing.websiteExperience.components')}</Typography>
        <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
          {on.map(({ id, placement }) => (
            <Typography key={id} component="li" variant="body2">
              {t('marketing.websiteExperience.componentIn', { vars: { name: names[id], place: t(PLACEMENT_LABEL[placement]) } })}
            </Typography>
          ))}
        </Stack>
      </Box>
    </Stack>
  );
}
