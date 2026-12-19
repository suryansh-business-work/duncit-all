import { useMemo, useState } from 'react';
import { Box, Menu, MenuItem } from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import { clusterPins, strategicDistanceText, NEARBY_TYPE_KEY, type StrategicPin, type StrategicPoint } from '@duncit/utils';
import type { PinFrame } from '@duncit/location';
import { useTranslation, type Translate } from '../i18n';
import type { MapAnchor, MapNode } from '../types';
import ConnectionLines from './ConnectionLines';
import { ANCHOR_COLOR, ANCHOR_INK } from './mapColors';
import PinButton from './PinButton';

/** Pins closer than this many pixels are drawn as one. */
const CLUSTER_GAP = 30;
/** How far, in pixels, a pin keeps from the star at the centre. */
const STAR_ROOM = 34;

type Spot = Pick<StrategicPin<MapNode>, 'x' | 'y'>;

const pointOf = ({ lat, lng }: { lat?: number | null; lng?: number | null }): StrategicPoint | null => (typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null);

const distanceOf = (t: Translate, node: MapNode) => strategicDistanceText(t, node.distance_km, node.entity.location_precision === 'AREA');

function pinLabel(t: Translate, { items }: StrategicPin<MapNode>): string {
  if (items.length > 1) return t('strategic.map.cluster', { count: items.length });
  const [node] = items;
  const vars = { name: node.entity.name, type: t(NEARBY_TYPE_KEY[node.entity.entity_type]) };
  return typeof node.distance_km === 'number' ? t('strategic.map.pin', { vars: { ...vars, distance: distanceOf(t, node) } }) : t('strategic.map.pinNoDistance', { vars });
}

/** The one type in a pin, the chosen partner's when it leads, or null for a mixed group. */
function typeOf({ items }: StrategicPin<MapNode>, selectedId: string | null) {
  const { id, entity_type: type } = items[0].entity;
  return id === selectedId || items.every((node) => node.entity.entity_type === type) ? type : null;
}

/** A partner right at the centre, such as the host's own venue, is drawn beside the star instead of under it. */
const besideStar = (pin: Spot, star: Spot | null) =>
  star && Math.hypot(pin.x - star.x, pin.y - star.y) < STAR_ROOM ? { x: star.x + STAR_ROOM, y: star.y } : { x: pin.x, y: pin.y };

interface Props {
  frame: PinFrame;
  anchor: MapAnchor;
  centreLabel: string;
  nodes: readonly MapNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onZoomTo: (points: StrategicPoint[]) => void;
}

/** Everything drawn over the map: the centre, the lines from it, the pins and the list a crowded pin opens. */
export default function PinBoard({ frame, anchor, centreLabel, nodes, selectedId, onSelect, onZoomTo }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<{ element: HTMLElement; items: MapNode[] } | null>(null);

  const placed = useMemo(
    () =>
      nodes.flatMap((node) => {
        const point = pointOf(node.entity);
        const at = point && frame.project(point);
        return at ? [{ id: node.entity.id, ...at, item: node }] : [];
      }),
    [nodes, frame]
  );
  // The chosen partner goes first, so it is never swallowed by a pin beside it.
  const pins = useMemo(() => {
    const isChosen = (id: string) => id === selectedId;
    return clusterPins([...placed.filter((pin) => isChosen(pin.id)), ...placed.filter((pin) => !isChosen(pin.id))], CLUSTER_GAP);
  }, [placed, selectedId]);

  const anchorPoint = pointOf(anchor);
  const centre = anchorPoint && frame.project(anchorPoint);

  const crowd = open?.items ?? [];
  const press = (pin: StrategicPin<MapNode>, element: HTMLElement) => {
    if (pin.items.length === 1) onSelect(pin.items[0].entity.id);
    else setOpen({ element, items: pin.items });
  };
  const choose = (id: string) => {
    setOpen(null);
    onSelect(id);
  };
  const zoom = (items: readonly MapNode[]) => {
    setOpen(null);
    onZoomTo(items.map((node) => pointOf(node.entity)).filter((point) => point !== null));
  };

  return (
    <>
      {centre ? (
        <ConnectionLines
          from={centre}
          lines={placed.map(({ id, x, y, item }) => ({ id, x, y, type: item.entity.entity_type, selected: id === selectedId, distance: distanceOf(t, item) }))}
        />
      ) : null}
      {pins.map((pin) => (
        <PinButton
          key={pin.key}
          {...besideStar(pin, centre)}
          type={typeOf(pin, selectedId)}
          label={pinLabel(t, pin)}
          count={pin.items.length}
          selected={pin.items.some((node) => node.entity.id === selectedId)}
          onPress={(element) => press(pin, element)}
          testId={`strategic-pin-${pin.key}`}
        />
      ))}
      {centre ? (
        <Box
          role="img"
          aria-label={`${centreLabel}: ${anchor.name}`}
          data-testid="strategic-anchor-pin"
          style={{ left: centre.x, top: centre.y }}
          sx={{
            position: 'absolute',
            transform: 'translate(-50%, -50%)',
            width: (theme) => theme.spacing(4.5),
            height: (theme) => theme.spacing(4.5),
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            border: 2,
            borderColor: 'common.white',
            bgcolor: ANCHOR_COLOR,
            color: ANCHOR_INK,
            boxShadow: 4,
            zIndex: 3,
            pointerEvents: 'none',
          }}
        >
          <StarIcon fontSize="small" />
        </Box>
      ) : null}
      <Menu anchorEl={open?.element} open={open !== null} onClose={() => setOpen(null)} data-testid="strategic-cluster-menu">
        <MenuItem onClick={() => zoom(crowd)} divider data-testid="strategic-cluster-zoom">
          {t('strategic.map.zoomIn')}
        </MenuItem>
        {crowd.map((node) => (
          <MenuItem key={node.entity.id} onClick={() => choose(node.entity.id)}>
            {t('strategic.map.pin', { vars: { name: node.entity.name, type: t(NEARBY_TYPE_KEY[node.entity.entity_type]), distance: distanceOf(t, node) } })}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
