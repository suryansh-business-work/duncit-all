import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import {
  editableTableZones,
  frameRectPolygon,
  isUsableFrameZone,
  type EditableTableZone,
  type VenueFramePoint as Point,
  type VenueZoneTable,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { graphqlRequest } from '@/services/graphql.client';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { FrameCanvas } from './FrameCanvas';
import { SetVenueSmartTableZonesDocument } from './queries';
import type { CameraDetail } from './useCameras';
import { ZoneDrawing, type DrawnZone } from './ZoneDrawing';
import { ZoneWaits } from './ZoneWaits';

export type ZoneTable = VenueZoneTable;

type Zone = EditableTableZone;

const savedZones = (camera: CameraDetail): Zone[] => editableTableZones(camera.table_zones);

/**
 * Pick a table, drag a box around it on the picture, repeat, save. How long to
 * wait before a table counts as taken or free is behind its own button: a
 * table keeps its waiting times when its box is redrawn, and a new one takes
 * the server's defaults.
 */
export function ZoneEditor({
  camera,
  first,
  tables,
  onDone,
}: Readonly<{
  camera: CameraDetail;
  first: ZoneTable;
  tables: readonly ZoneTable[];
  onDone: () => void;
}>) {
  const { t } = useTranslation();
  const { danger } = useThemeColors();
  const [zones, setZones] = useState<Zone[]>(() => savedZones(camera));
  const [selected, setSelected] = useState(first.id);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [tooSmall, setTooSmall] = useState(false);
  const [waitsWrong, setWaitsWrong] = useState(false);
  const [waitsOpen, setWaitsOpen] = useState(false);
  const action = useVenueSmartAction('tableZones', t('venueSmartCameras.common.saveFailed'));
  // A table removed since (a reload) falls back to the first one.
  const table = tables.find((item) => item.id === selected) ?? first;
  const current = zones.find((zone) => zone.table_id === table.id);
  const others = zones.filter((zone) => zone.table_id !== table.id);

  const draw = (from: Point, to: Point, done: boolean) => {
    if (!done) {
      setDraft(frameRectPolygon(from, to));
      return;
    }
    setDraft(null);
    setTooSmall(!isUsableFrameZone(from, to));
    if (!isUsableFrameZone(from, to)) return;
    setZones([
      ...others,
      { ...current, table_id: table.id, label: table.label, polygon: frameRectPolygon(from, to) },
    ]);
  };
  const pickTable = (id: string) => {
    setSelected(id);
    setWaitsWrong(false);
  };
  const removeBox = () => {
    setZones(others);
    setWaitsWrong(false);
  };
  const save = async () => {
    const payload = zones.map(({ table_id, polygon, occupied_after_sec, vacant_after_sec }) => ({
      table_id,
      polygon: polygon.map(({ x, y }) => ({ x, y })),
      occupied_after_sec,
      vacant_after_sec,
    }));
    const saved = await action.run(() =>
      graphqlRequest(
        SetVenueSmartTableZonesDocument,
        { id: camera.id, zones: payload },
        { auth: true },
      ),
    );
    if (saved) onDone();
  };

  const shown: DrawnZone[] = draft
    ? [...others, { table_id: table.id, label: table.label, polygon: draft }]
    : zones;
  return (
    <YStack gap={16}>
      <StatementChoice
        testID="venue-smart-zone-table"
        label={t('venueSmartCameras.cameras.zones.pickTable')}
        options={tables.map((item) => ({ value: item.id, label: item.label }))}
        value={table.id}
        onChange={pickTable}
      />
      <Text fontSize={15} color="$color">
        {t(
          current
            ? 'venueSmartCameras.cameras.zones.redraw'
            : 'venueSmartCameras.cameras.zones.howTo',
          { vars: { table: table.label } },
        )}
      </Text>
      <FrameCanvas
        testID="venue-smart-zone-canvas"
        camera={camera}
        label={t('venueSmartCameras.cameras.zones.canvasLabel', { vars: { table: table.label } })}
        onDraw={draw}
      >
        {(size) => <ZoneDrawing size={size} zones={shown} selected={table.id} />}
      </FrameCanvas>
      {tooSmall ? (
        <Text testID="venue-smart-zone-small" role="alert" fontSize={14} color="$danger">
          {t('venueSmartCameras.cameras.zones.tooSmall')}
        </Text>
      ) : null}
      <PinnedActions>
        <ActionError message={action.error} testID="venue-smart-zones-error" />
        <DuncitButton
          testID="venue-smart-zones-save"
          label={t('venueSmartCameras.common.save')}
          size="lg"
          fullWidth
          disabled={waitsWrong}
          loading={action.busy}
          onPress={() => void save()}
        />
      </PinnedActions>
      {current ? (
        <>
          <DuncitButton
            testID="venue-smart-zone-remove"
            label={t('venueSmartCameras.cameras.zones.remove', { vars: { table: table.label } })}
            variant="ghost"
            tone="danger"
            icon={<MaterialIcons name="delete-outline" size={18} color={danger} />}
            fullWidth
            onPress={removeBox}
          />
          {waitsOpen ? (
            <ZoneWaits
              key={table.id}
              zone={current}
              onChange={(waits) => {
                setWaitsWrong(waits === null);
                if (waits) setZones([...others, { ...current, ...waits }]);
              }}
            />
          ) : (
            <DuncitButton
              testID="venue-smart-zone-waits"
              label={t('venueSmartCameras.cameras.zones.waits')}
              variant="ghost"
              fullWidth
              onPress={() => setWaitsOpen(true)}
            />
          )}
        </>
      ) : null}
    </YStack>
  );
}
