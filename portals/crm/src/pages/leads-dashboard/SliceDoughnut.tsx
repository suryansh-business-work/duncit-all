import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ArcElement, Chart as ChartJS, Legend, Tooltip as ChartTooltip } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { useTranslation } from '@duncit/shell';
import NoData from './NoData';

ChartJS.register(ArcElement, ChartTooltip, Legend);

export interface DoughnutSlice {
  key: string;
  label: string;
  count: number;
  colour: string;
}

/** A share-of-the-whole chart; "no leads" in place of an empty ring. */
export default function SliceDoughnut({ title, slices }: Readonly<{ title: string; slices: readonly DoughnutSlice[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const data = useMemo(
    () => ({
      labels: slices.map((slice) => slice.label),
      datasets: [
        {
          data: slices.map((slice) => slice.count),
          backgroundColor: slices.map((slice) => slice.colour),
          borderColor: theme.palette.background.paper,
          borderWidth: 2,
        },
      ],
    }),
    [slices, theme.palette.background.paper]
  );
  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: { legend: { position: 'bottom' as const, labels: { boxWidth: 12, padding: 10, color: theme.palette.text.secondary } } },
    }),
    [theme.palette.text.secondary]
  );
  if (slices.every((slice) => slice.count === 0)) return <NoData />;
  return (
    <Box sx={{ height: '100%', minHeight: 200 }}>
      <Doughnut data={data} options={options} role="img" aria-label={t('crmLeadsDash.chartAria', { vars: { title, count: slices.length } })} />
    </Box>
  );
}
