import { useEffect, useState } from 'react';
import { Share } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ErrorLine } from './PosBits';
import { VsPosReprintKotDocument } from './posOps';
import { billTickets, kotText } from './printText';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

interface Props {
  open: boolean;
  bill: VsPosBillFragment;
  onClose: () => void;
}

/**
 * A kitchen ticket again, for a printer that jammed: pick the ticket, and the
 * server's copy of it goes to the phone's share sheet (a print app, or a
 * message to the kitchen). Nothing new is sent to the kitchen.
 */
export function KotReprintDialog({ open, bill, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const request = usePosRequest();
  const write = usePosWrite('reprintKot');
  const [printed, setPrinted] = useState<string | null>(null);
  useEffect(() => {
    if (open) setPrinted(null);
  }, [open]);
  const reprint = (kotId: string) =>
    write.run(
      `reprint:${kotId}`,
      () => request(VsPosReprintKotDocument, { kot_id: kotId }),
      ({ reprintVenuePosKot: kot }) => {
        setPrinted(kot.kot_no);
        fireAndForget(Share.share({ message: kotText(t, kot), title: kot.kot_no }));
      },
    );
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="pos-kot-reprint"
      title={t('venueSmartPos.kot.title')}
      subtitle={t('venueSmartPos.kot.body')}
      closeLabel={t('venueSmartPos.common.close')}
    >
      <YStack gap={8}>
        {billTickets(bill).map((ticket, index) => (
          <SurfaceCard key={ticket.kotId} gap={8} testID={`pos-kot-${ticket.kotId}`}>
            <Text fontSize={15} fontWeight="700" color="$color">
              {t('venueSmartPos.kot.ticket', { vars: { n: index + 1 } })}
            </Text>
            <Text fontSize={14} color="$muted">
              {ticket.lines
                .map((line) =>
                  t('venueSmartPos.bill.line', { vars: { qty: line.qty, name: line.name } }),
                )
                .join(', ')}
            </Text>
            <DuncitButton
              testID={`pos-kot-print-${ticket.kotId}`}
              label={t('venueSmartPos.kot.print')}
              variant="soft"
              tone="neutral"
              icon={<MaterialIcons name="print" size={18} color={accent} />}
              fullWidth
              loading={write.busy === `reprint:${ticket.kotId}`}
              disabled={write.busy !== null}
              onPress={() => fireAndForget(reprint(ticket.kotId))}
            />
          </SurfaceCard>
        ))}
        {printed ? (
          <Text testID="pos-kot-printed" fontSize={14} color="$success" aria-live="polite">
            {t('venueSmartPos.kot.printed', { vars: { no: printed } })}
          </Text>
        ) : null}
        <ErrorLine testID="pos-kot-error" message={write.error} />
      </YStack>
    </DuncitDialog>
  );
}
