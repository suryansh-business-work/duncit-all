import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { frameRectPolygon, isUsableFrameZone, type VenueFramePoint as Point } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { FrameCanvas } from './FrameCanvas';
import { SetVenueSmartTableZonesDocument } from './queries';
import type { CameraDetail } from './useCameras';
import { ZoneDrawing, type DrawnZone } from './ZoneDrawing';

export interface ZoneTable {
  id: string;
  label: string;
}

type Zone = DrawnZone & { occupied_after_sec?: number; vacant_after_sec?: number };

const savedZones = (camera: CameraDetail): Zone[] =>
  camera.table_zones.map((zone) => ({
    table_id: zone.table_id,
    label: zone.table_label,
    polygon: zone.polygon.map(({ x, y }) => ({ x, y })),
    occupied_after_sec: zone.occupied_after_sec,
    vacant_after_sec: zone.vacant_after_sec,
  }));

/**
 * Pick a table, drag a box around it on the picture, repeat, save. A table
 * keeps its waiting times when its box is redrawn; a new one takes the
 * server's defaults.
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
  const [zones, setZones] = useState<Zone[]>(() => savedZones(camera));
  const [selected, setSelected] = useState(first.id);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [tooSmall, setTooSmall] = useState(false);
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
        onChange={setSelected}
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
        label={t('venueSmartCameras.cameras.zones.canvasLabel', { vars: { table: table.label } })}
        placeholder={t('venueSmartCameras.cameras.framePlaceholder')}
        onDraw={draw}
      >
        {(size) => <ZoneDrawing size={size} zones={shown} selected={table.id} />}
      </FrameCanvas>
      {tooSmall ? (
        <Text testID="venue-smart-zone-small" role="alert" fontSize={14} color="$danger">
          {t('venueSmartCameras.cameras.zones.tooSmall')}
        </Text>
      ) : null}
      {current ? (
        <DuncitButton
          testID="venue-smart-zone-remove"
          label={t('venueSmartCameras.cameras.zones.remove', { vars: { table: table.label } })}
          variant="ghost"
          tone="danger"
          fullWidth
          onPress={() => setZones(others)}
        />
      ) : null}
      <ActionError message={action.error} testID="venue-smart-zones-error" />
      <DuncitButton
        testID="venue-smart-zones-save"
        label={t('venueSmartCameras.common.save')}
        size="lg"
        fullWidth
        loading={action.busy}
        onPress={() => void save()}
      />
    </YStack>
  );
}
