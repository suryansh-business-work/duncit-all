import { Box } from '@mui/material';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import type { CampaignNumbers } from '../../rates';
import type { SocialCampaignFigure, SocialMetric } from '../queries';
import { metricLabel } from '../social-copy';
import type { FigureFormat } from './useFigureFormat';

/** A column of counts; a dash where nobody gave one. */
export const countColumn = <R extends object>(numbers: CampaignNumbers, field: keyof R & string, headerName: string, hide = false): DuncitColumn<R> => ({
  field,
  headerName,
  type: 'number',
  width: 120,
  hide,
  valueGetter: (row) => {
    const value: unknown = row[field];
    return typeof value === 'number' ? numbers.count(value) : EM_DASH;
  },
});

interface Measured {
  figures: readonly SocialCampaignFigure[];
}

/** A row with its figures by name: as they are shown, and as they are sorted. */
export type WithFigures<R> = R & {
  cells: Partial<Record<SocialMetric, SocialCampaignFigure>>;
  values: Partial<Record<SocialMetric, number | null>>;
};

export const withFigures = <R extends Measured>(row: R): WithFigures<R> => ({
  ...row,
  cells: Object.fromEntries(row.figures.map((figure) => [figure.metric, figure])),
  values: Object.fromEntries(row.figures.map(({ metric, value }) => [metric, value])),
});

/** The figures looked at first. The others are in the column menu. */
const FIRST: ReadonlySet<SocialMetric> = new Set<SocialMetric>(['VIEWS', 'REACH', 'ENGAGEMENT', 'LIKES', 'COMMENTS', 'SHARES', 'SAVES']);

/** A figure or, where there is none, that there is none and why. */
function FigureCell({ figure, format }: Readonly<{ figure: SocialCampaignFigure | undefined; format: FigureFormat }>) {
  const { t } = useTranslation();
  if (figure && figure.value !== null) return <>{format(figure.metric, figure.value)}</>;
  return (
    <Box component="span" title={figure?.why} sx={{ color: 'text.secondary' }}>
      {t('marketing.campaigns.social.figure.none')}
    </Box>
  );
}

/** A column for every figure the network counts for any of the rows. */
export function figureColumns<R extends Measured>(t: T, format: FigureFormat, rows: readonly WithFigures<R>[]): DuncitColumn<WithFigures<R>>[] {
  const counted = new Set(rows.flatMap(({ figures }) => figures.flatMap(({ metric, gap }) => (gap === 'NOT_SUPPORTED' ? [] : [metric]))));
  return [...counted].map((metric) => ({
    field: `values.${metric}`,
    headerName: metricLabel(t, metric),
    type: 'number',
    width: 130,
    hide: !FIRST.has(metric),
    valueGetter: (row) => row.values[metric],
    cellRenderer: (row) => <FigureCell figure={row.cells[metric]} format={format} />,
  }));
}
