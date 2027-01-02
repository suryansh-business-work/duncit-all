import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { DuncitButton } from '@duncit/buttons';
import {
  editableTableZones,
  framePolygonBounds,
  frameRectPolygon,
  isUsableFrameZone,
  type EditableTableZone,
  type VenueFramePoint,
  type VenueZoneTable,
} from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SET_TABLE_ZONES, type CameraDetail } from './cameras.documents';
import FrameBoard from './FrameBoard';
import { FramePointsForm } from './forms/frame-points';
import { ZoneWaitsForm } from './forms/zone-waits';
import ZoneShapes, { type DrawnZone } from './ZoneShapes';

export type ZoneTable = VenueZoneTable;

type Zone = EditableTableZone;

const savedZones = (camera: CameraDetail): Zone[] => editableTableZones(camera.table_zones);

/**
 * Pick a table, drag a box around it on the picture (or type its edges),
 * repeat, save. How long to wait before a table counts as taken or free is
 * behind its own button: a table keeps its waiting times when its box is
 * redrawn, and a new one takes the server's defaults.
 */
export default function TableZonesEditor({ camera, first, tables }: Readonly<{ camera: CameraDetail; first: ZoneTable; tables: readonly ZoneTable[] }>) {
  const { t } = useFloorCopy();
  const [zones, setZones] = useState<Zone[]>(() => savedZones(camera));
  const [table, setTable] = useState<ZoneTable>(first);
  const [draft, setDraft] = useState<VenueFramePoint[] | null>(null);
  const [tooSmall, setTooSmall] = useState(false);
  const [waitsWrong, setWaitsWrong] = useState(false);
  const [waitsOpen, setWaitsOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [send] = useMutation(WEB_SET_TABLE_ZONES);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'tableZones');
  const current = zones.find((zone) => zone.table_id === table.id);
  const others = zones.filter((zone) => zone.table_id !== table.id);
  const vars = { vars: { table: table.label } };
  const draw = (from: VenueFramePoint, to: VenueFramePoint, done: boolean) => {
    setSaved(false);
    if (!done) {
      setDraft(frameRectPolygon(from, to));
      return;
    }
    setDraft(null);
    const usable = isUsableFrameZone(from, to);
    setTooSmall(!usable);
    if (usable) setZones([...others, { ...current, table_id: table.id, label: table.label, polygon: frameRectPolygon(from, to) }]);
  };
  const pickTable = (next: ZoneTable) => {
    setTable(next);
    setWaitsWrong(false);
  };
  const removeBox = () => {
    setZones(others);
    setWaitsWrong(false);
  };
  const save = async () => {
    const payload = zones.map(({ table_id, polygon, occupied_after_sec, vacant_after_sec }) => ({ table_id, polygon, occupied_after_sec, vacant_after_sec }));
    if (await action.run(() => send({ variables: { id: camera.id, zones: payload } }))) setSaved(true);
  };
  const shown: DrawnZone[] = draft ? [...others, { table_id: table.id, label: table.label, polygon: draft }] : zones;
  const box = current ? framePolygonBounds(current.polygon) : null;
  const from = box ? { x: box.x, y: box.y } : null;
  const to = box ? { x: box.x + box.width, y: box.y + box.height } : null;
  return (
    <Stack spacing={1.5} data-testid="camera-zones">
      <Typography variant="h6" component="h2">
        {t('venueSmartCameras.cameras.zones.title')}
      </Typography>
      <TextField select label={t('venueSmartCameras.cameras.zones.pickTable')} value={table.id} sx={{ maxWidth: 320 }} data-testid="camera-zones-table">
        {tables.map((item) => (
          <MenuItem key={item.id} value={item.id} onClick={() => pickTable(item)}>
            {item.label}
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="body2">{t(current ? 'venueSmartCameras.cameras.zones.redraw' : 'venueSmartCameras.cameras.zones.howTo', vars)}</Typography>
      <FrameBoard label={t('venueSmartCameras.cameras.zones.canvasLabel', vars)} kind={camera.kind} onDraw={draw} testId="camera-zones-board">
        <ZoneShapes zones={shown} selected={table.id} />
      </FrameBoard>
      <FramePointsForm
        key={`${table.id}-${JSON.stringify(box)}`}
        labels={[t('venueSmartWebFloor.cameras.left'), t('venueSmartWebFloor.cameras.top'), t('venueSmartWebFloor.cameras.right'), t('venueSmartWebFloor.cameras.bottom')]}
        from={from}
        to={to}
        onApply={(a, b) => draw(a, b, true)}
        testId="camera-zones-points"
      />
      {tooSmall ? (
        <Alert severity="warning" role="alert" data-testid="camera-zones-small">
          {t('venueSmartCameras.cameras.zones.tooSmall')}
        </Alert>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <DuncitButton variant="contained" disabled={action.busy || waitsWrong} onClick={save} data-testid="camera-zones-save">
          {t('venueSmartCameras.common.save')}
        </DuncitButton>
        {current ? (
          <DuncitButton color="error" startIcon={<DeleteOutlineIcon />} onClick={removeBox} data-testid="camera-zones-remove">
            {t('venueSmartCameras.cameras.zones.remove', vars)}
          </DuncitButton>
        ) : null}
        {current && !waitsOpen ? (
          <DuncitButton onClick={() => setWaitsOpen(true)} data-testid="camera-zones-change-waits">
            {t('venueSmartCameras.cameras.zones.waits')}
          </DuncitButton>
        ) : null}
      </Stack>
      {current && waitsOpen ? (
        <ZoneWaitsForm
          key={table.id}
          zone={current}
          onChange={(waits) => {
            setSaved(false);
            setWaitsWrong(waits === null);
            if (waits) setZones([...others, { ...current, ...waits }]);
          }}
        />
      ) : null}
      {saved ? (
        <Alert severity="success" role="status" data-testid="camera-zones-saved">
          {t('venueSmartWebFloor.cameras.saved')}
        </Alert>
      ) : null}
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="camera-zones-error">
          {action.error}
        </Alert>
      ) : null}
    </Stack>
  );
}
