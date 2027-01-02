import { useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { venuePosScan } from '@duncit/utils';
import type { BarcodeSettings } from 'expo-camera';
import { Text, XStack, YStack } from 'tamagui';
import { z } from 'zod';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { QrScanner } from '../shared/QrScanner';
import { hasChoices, type MenuDish } from './dishForm';
import { VsPosRegistersDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** The codes printed on packs and shelf labels. */
const PACK_CODES: BarcodeSettings = {
  barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
};

interface Props {
  dishes: readonly MenuDish[];
  onPick: (dish: MenuDish) => void;
}

/**
 * Scan or type a barcode to add its dish: with the phone's camera, or with a
 * Bluetooth scanner, which types the code and presses Enter. A dish with
 * choices opens them, as a tap on it does.
 */
function BarcodeField({ dishes, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const schema = useMemo(
    () =>
      z.object({
        code: z
          .string()
          .trim()
          .min(1, { error: t('venueSmartPos.scan.empty') }),
      }),
    [t],
  );
  const { control, handleSubmit, reset } = useForm<{ code: string }>({
    resolver: zodResolver(schema),
    defaultValues: { code: '' },
  });

  const add = (code: string) => {
    const { dish, refusal } = venuePosScan(t, dishes, code);
    if (!dish) {
      setResult({ ok: false, text: refusal });
      return;
    }
    const text = t('venueSmartPos.scan.added', { vars: { name: dish.name } });
    setResult(hasChoices(dish) ? null : { ok: true, text });
    onPick(dish);
  };
  const submit = () =>
    fireAndForget(
      handleSubmit(({ code }) => {
        add(code);
        reset();
      })(),
    );

  return (
    <YStack gap={8} testID="pos-barcode">
      {scanning ? (
        <QrScanner
          testID="pos-barcode-camera"
          codes={PACK_CODES}
          copy={{
            view: t('venueSmartPos.scan.view'),
            hint: t('venueSmartPos.scan.hint'),
            ask: t('venueSmartPos.scan.ask'),
            allow: t('venueSmartPos.scan.allow'),
            blocked: t('venueSmartPos.scan.blocked'),
            settings: t('venueSmartPos.scan.openSettings'),
            close: t('venueSmartPos.scan.typeInstead'),
          }}
          onScanned={(code) => {
            setScanning(false);
            add(code.trim());
          }}
          onClose={() => setScanning(false)}
        />
      ) : (
        <>
          <FormTextField
            control={control}
            name="code"
            label={t('venueSmartPos.scan.label')}
            autoCapitalize="none"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={submit}
          />
          <XStack gap={8}>
            <YStack flex={1}>
              <DuncitButton
                testID="pos-barcode-scan"
                label={t('venueSmartPos.scan.camera')}
                variant="soft"
                fullWidth
                onPress={() => setScanning(true)}
              />
            </YStack>
            <DuncitButton
              testID="pos-barcode-add"
              label={t('venueSmartPos.scan.add')}
              variant="outline"
              onPress={submit}
            />
          </XStack>
        </>
      )}
      {result ? (
        <Text
          testID="pos-barcode-result"
          role="status"
          aria-live="polite"
          fontSize={14}
          fontWeight="600"
          color={result.ok ? '$success' : '$danger'}
        >
          {result.text}
        </Text>
      ) : null}
    </YStack>
  );
}

/** The barcode row over the menu, only on a till whose settings switch the scanner on. */
export function BarcodeAdd({
  venueId,
  registerId,
  ...field
}: Readonly<Props & { venueId: string; registerId: string }>) {
  const request = usePosRequest();
  const fetcher = useCallback(
    async () => (await request(VsPosRegistersDocument, { venue_id: venueId })).venueRegisters,
    [request, venueId],
  );
  const registers = usePosLoad(fetcher, 'scannerSetting');
  const register = registers.data?.find((each) => each.id === registerId);
  return register?.settings.barcode_scanner ? <BarcodeField {...field} /> : null;
}
