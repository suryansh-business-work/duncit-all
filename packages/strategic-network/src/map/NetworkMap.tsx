import { Alert, Box, Skeleton, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { createLogger } from '@duncit/logs';
import { useMapsApi } from '@duncit/location';
import { NEARBY_TYPE_TAB_KEY, STRATEGIC_TYPES, type NearbyType } from '@duncit/utils';
import { useTranslation } from '../i18n';
import type { MapAnchor, MapNetwork } from '../types';
import { ANCHOR_COLOR, typeColor } from './mapColors';
import MapCanvas from './MapCanvas';

interface Props {
  anchor: MapAnchor;
  network: MapNetwork | undefined;
  radiusKm: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The kinds of partner this map can show, for its legend. */
  types?: readonly NearbyType[];
  /** What the star is; the research centre unless the screen says otherwise. */
  centreLabel?: string;
  /** The zone's readiness shade, which fills the radius circle. */
  areaColor?: string;
}

const EMPTY: MapNetwork['nodes'] = [];

const LOGGER = createLogger('portal');
const logMapFailure = (error: unknown) => LOGGER.warn('strategic-network', 'maps.load', { error });

function Dot({ color }: Readonly<{ color: string }>) {
  return <Box component="span" aria-hidden sx={{ width: (theme) => theme.spacing(1.5), height: (theme) => theme.spacing(1.5), borderRadius: '50%', bgcolor: color }} />;
}

/** What each pin colour means, in words. */
function Legend({ types, centreLabel }: Readonly<{ types: readonly NearbyType[]; centreLabel: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const entries = [
    { key: 'anchor', color: ANCHOR_COLOR, label: centreLabel },
    ...types.map((type) => ({ key: type, color: typeColor(theme, type).main, label: t(NEARBY_TYPE_TAB_KEY[type]) })),
  ];
  return (
    <Stack direction="row" component="ul" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, listStyle: 'none', m: 0, p: 0 }} data-testid="strategic-map-legend">
      {entries.map(({ key, color, label }) => (
        <Stack key={key} component="li" direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Dot color={color} />
          <Typography variant="caption">{label}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/** What the map leaves out, so nobody reads it as the whole list. */
function MapNotes({ network }: Readonly<{ network: MapNetwork }>) {
  const { t } = useTranslation();
  const notes = [
    network.total === 0 ? t('strategic.map.empty') : '',
    network.unplaced > 0 ? t('strategic.map.unplaced', { count: network.unplaced }) : '',
    network.truncated ? t('strategic.map.truncated', { vars: { shown: network.nodes.length, total: network.total } }) : '',
  ].filter(Boolean);
  return notes.map((note) => (
    <Typography key={note} variant="caption" sx={{ color: 'text.secondary' }} role="status">
      {note}
    </Typography>
  ));
}

/** The partners around one research centre. The table beside it always holds the same matches, so nothing depends on the map. */
export default function NetworkMap({ anchor, network, radiusKm, selectedId, onSelect, types = STRATEGIC_TYPES, centreLabel, areaColor }: Readonly<Props>) {
  const { t } = useTranslation();
  const star = centreLabel ?? t('strategic.map.anchor');
  const state = useMapsApi(logMapFailure);
  const centre = typeof anchor.lat === 'number' && typeof anchor.lng === 'number' ? { lat: anchor.lat, lng: anchor.lng } : null;

  let body;
  if (state.kind === 'loading') body = <Skeleton variant="rectangular" sx={{ position: 'absolute', inset: 0, height: 'auto' }} data-testid="strategic-map-loading" />;
  else if (state.kind === 'no-key') body = <Alert severity="info">{t('strategic.map.noKey')}</Alert>;
  else if (state.kind === 'failed') body = <Alert severity="warning">{t('strategic.map.failed')}</Alert>;
  else if (centre) body = <MapCanvas maps={state.maps} anchor={anchor} centreLabel={star} centre={centre} nodes={network?.nodes ?? EMPTY} radiusKm={radiusKm} selectedId={selectedId} onSelect={onSelect} areaColor={areaColor} />;
  else body = <Alert severity="info">{t('strategic.map.noAnchor')}</Alert>;

  const drawn = state.kind === 'loading' || (state.kind === 'ready' && centre !== null);
  return (
    <Stack spacing={1} data-testid="strategic-map">
      <Box sx={{ position: 'relative', height: (theme) => (drawn ? theme.spacing(52) : 'auto'), borderRadius: 1, overflow: 'hidden' }}>{body}</Box>
      {drawn ? <Legend types={types} centreLabel={star} /> : null}
      {network ? <MapNotes network={network} /> : null}
    </Stack>
  );
}
