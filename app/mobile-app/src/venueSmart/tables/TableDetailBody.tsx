import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VenueTableStatus } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { StatusSwitcher } from './StatusSwitcher';
import { TableAutomations } from './TableAutomations';
import { TableFormDialog } from './TableFormDialog';
import { TableHistory } from './TableHistory';
import { TableOpenOrder } from './TableOpenOrder';
import { TableQrSection } from './TableQrSection';
import type { TableDetail } from './useTableDetail';

export interface TableActions {
  busy: string | null;
  actionError: string | null;
  reload: () => Promise<void>;
  setStatus: (status: VenueTableStatus) => Promise<void>;
  rotateQr: () => Promise<void>;
  remove: () => Promise<void>;
}

/** The table's name, seats, area and floor, with Edit. */
function TableSummary({ table, onEdit }: Readonly<{ table: TableDetail; onEdit: () => void }>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const place = [table.area, table.floor].filter(Boolean).join(' · ');
  return (
    <SurfaceCard gap={6}>
      <XStack alignItems="center" gap={12}>
        <Text
          testID="table-label"
          flex={1}
          fontSize={28}
          fontWeight="700"
          color="$color"
          numberOfLines={1}
        >
          {table.label}
        </Text>
        <DuncitButton
          testID="table-edit"
          label={t('venueSmartFloor.detail.edit')}
          variant="outline"
          tone="neutral"
          size="sm"
          icon={<MaterialIcons name="edit" size={16} color={color} />}
          onPress={onEdit}
        />
      </XStack>
      <Text fontSize={14} color="$muted">
        {t('venueSmartFloor.tables.seats', { vars: { count: table.seats } })}
        {place ? ` · ${place}` : ''}
      </Text>
    </SurfaceCard>
  );
}

/** One table's page: status (one tap), its open order, name and seats, QR, what it does on its own, history and delete. */
export function TableDetailBody({
  table,
  actions,
}: Readonly<{ table: TableDetail; actions: TableActions }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const vars = { vars: { name: table.label } };
  return (
    <YStack gap={20}>
      <TableSummary table={table} onEdit={() => setEditing(true)} />
      {actions.actionError ? (
        <Text role="alert" testID="table-action-error" fontSize={13} color="$danger">
          {actions.actionError}
        </Text>
      ) : null}
      <StatusSwitcher
        value={table.status}
        busy={actions.busy}
        onChange={(status) => fireAndForget(actions.setStatus(status))}
      />
      {isOn(VENUE_SMART_FLAGS.POS) ? <TableOpenOrder order={table.open_order} /> : null}
      {isOn(VENUE_SMART_FLAGS.TABLE_QR) ? (
        <>
          <TableQrSection
            key={table.qr_token}
            id={table.id}
            label={table.label}
            qrToken={table.qr_token}
            rotating={actions.busy === 'qr'}
            onRotate={actions.rotateQr}
          />
          <TableAutomations table={table} onSaved={actions.reload} />
        </>
      ) : null}
      <TableHistory history={table.history} />
      <DuncitButton
        testID="table-delete"
        label={t('venueSmartFloor.detail.delete')}
        accessibilityLabel={t('venueSmartFloor.detail.deleteLabel', vars)}
        variant="outline"
        tone="danger"
        fullWidth
        onPress={() => setDeleting(true)}
      />
      <ConfirmDialog
        open={deleting}
        testID="table-delete-confirm"
        title={t('venueSmartFloor.detail.deleteTitle', vars)}
        message={t('venueSmartFloor.detail.deleteBody')}
        confirmLabel={t('venueSmartFloor.detail.deleteConfirm')}
        cancelLabel={t('venueSmartFloor.form.cancel')}
        destructive
        busy={actions.busy === 'delete'}
        onConfirm={() => fireAndForget(actions.remove().then(() => setDeleting(false)))}
        onCancel={() => setDeleting(false)}
      />
      <TableFormDialog
        open={editing}
        venueId={table.venue_id}
        table={table}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          fireAndForget(actions.reload());
        }}
      />
    </YStack>
  );
}
