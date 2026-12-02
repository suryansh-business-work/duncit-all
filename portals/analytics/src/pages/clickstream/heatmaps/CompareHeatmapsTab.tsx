import { useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamHeatmap } from '@duncit/gql-types';
import { useDebouncedValue } from '@duncit/ui';
import { CLICKSTREAM_PLATFORMS, type HeatmapKind } from '../common/labels';
import QueryState from '../common/QueryState';
import HeatmapCanvas from './HeatmapCanvas';
import HeatmapControls from './HeatmapControls';
import { CLICKSTREAM_HEATMAP_COMPARE } from './queries';
import ScreenPicker from './ScreenPicker';

export type CompareMode = 'platform' | 'version';

interface Props {
  mode: CompareMode;
  filter: ClickstreamFilterInput;
}

function Side({ title, heatmap, intensity }: Readonly<{ title: string; heatmap: ClickstreamHeatmap; intensity: number }>) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{title}</Typography>
      <HeatmapCanvas grid={heatmap} cells={heatmap.cells} intensity={intensity} background={heatmap.background} ariaLabel={title} canvasRef={ref} testId={`clickstream-compare-${title}`} />
    </Stack>
  );
}

/** One screen under two platforms or two versions, side by side with the difference. */
export default function CompareHeatmapsTab({ mode, filter }: Readonly<Props>) {
  const { t } = useTranslation();
  const diffRef = useRef<HTMLCanvasElement | null>(null);
  const [screen, setScreen] = useState('');
  const [left, setLeft] = useState(mode === 'platform' ? 'android' : '');
  const [right, setRight] = useState(mode === 'platform' ? 'ios' : '');
  const [kind, setKind] = useState<HeatmapKind | ''>('');
  const [intensity, setIntensity] = useState(1);
  const leftValue = useDebouncedValue(left.trim(), 400);
  const rightValue = useDebouncedValue(right.trim(), 400);
  const side = (value: string): ClickstreamFilterInput => (mode === 'platform' ? { ...filter, platform: value } : { ...filter, app_version: value });
  const ready = Boolean(screen && leftValue && rightValue);
  const { data, loading, error } = useQuery(CLICKSTREAM_HEATMAP_COMPARE, {
    variables: { screen, kind: kind || null, left: side(leftValue), right: side(rightValue) },
    skip: !ready,
  });
  const result = data?.compareClickstreamHeatmaps;
  const field = (label: string, value: string, onChange: (next: string) => void, testId: string) =>
    mode === 'platform' ? (
      <TextField select size="small" label={label} value={value} onChange={(event) => onChange(event.target.value)} sx={{ minWidth: 160 }} slotProps={{ htmlInput: { 'data-testid': testId } }}>
        {CLICKSTREAM_PLATFORMS.map((one) => (
          <MenuItem key={one.value} value={one.value}>
            {t(one.label)}
          </MenuItem>
        ))}
      </TextField>
    ) : (
      <TextField size="small" label={label} value={value} onChange={(event) => onChange(event.target.value)} placeholder={t('analytics.clickstream.heatmaps.versionHint')} slotProps={{ htmlInput: { 'data-testid': testId } }} />
    );
  return (
    <Stack spacing={2} data-testid={`clickstream-compare-${mode}`}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <ScreenPicker filter={filter} value={screen} onChange={setScreen} />
        {field(t('analytics.clickstream.heatmaps.left'), left, setLeft, 'clickstream-compare-left')}
        {field(t('analytics.clickstream.heatmaps.right'), right, setRight, 'clickstream-compare-right')}
      </Stack>
      <HeatmapControls kind={kind} onKind={setKind} intensity={intensity} onIntensity={setIntensity} canvasRef={diffRef} fileName={`heatmap-diff-${screen}`} />
      {!ready && <Typography variant="body2" color="text.secondary">{t('analytics.clickstream.heatmaps.compareHint')}</Typography>}
      {ready && (
        <QueryState loading={loading && !result} error={error} testId="clickstream-compare">
          {result && (
            <Stack spacing={2} data-testid="clickstream-compare-result">
              {result.note && <Alert severity="info">{result.note}</Alert>}
              <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3}>
                <Side title={leftValue} heatmap={result.left} intensity={intensity} />
                <Side title={rightValue} heatmap={result.right} intensity={intensity} />
                <Stack spacing={1}>
                  <Typography variant="subtitle2">{t('analytics.clickstream.heatmaps.difference')}</Typography>
                  <HeatmapCanvas grid={result.left} cells={result.diff} intensity={intensity} diff ariaLabel={t('analytics.clickstream.heatmaps.difference')} canvasRef={diffRef} testId="clickstream-compare-diff" />
                  <Typography variant="caption" color="text.secondary">{t('analytics.clickstream.heatmaps.diffLegend')}</Typography>
                </Stack>
              </Stack>
            </Stack>
          )}
        </QueryState>
      )}
    </Stack>
  );
}
