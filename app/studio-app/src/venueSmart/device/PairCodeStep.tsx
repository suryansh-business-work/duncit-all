import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { spacing } from '@duncit/auth-tokens';
import { Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { pairingFormSchema, type PairingFormValues } from './pairing';
import { PairingNoteLine } from './PairingNoteLine';
import { PairQrScanner } from './PairQrScanner';
import type { Pairing } from './usePairing';

/** A pairing code is six digits (venueDevice.constants PAIRING_CODE_PATTERN). */
const CODE_LENGTH = 6;

/** Step one: scan the QR on the owner's phone (the scanner is open already), or type its six digits. */
export function PairCodeStep({
  initialCode,
  pairing,
}: Readonly<{ initialCode: string; pairing: Pairing }>) {
  const { t } = useStudioCopy();
  const { accent } = useThemeColors();
  // A code that came with a link is being checked: nothing to scan.
  const [scanning, setScanning] = useState(!initialCode);
  const schema = useMemo(() => pairingFormSchema(t('venueSmart.device.pair.codeRule')), [t]);
  const { control, handleSubmit } = useForm<PairingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: initialCode },
  });
  const submit = handleSubmit((values) => pairing.check(values.code));
  const scanned = (payload: string) => {
    setScanning(false);
    pairing.scanned(payload);
  };

  return (
    <SurfaceCard testID="pair-code-step" gap={spacing.fieldField}>
      <Text fontSize={16} color="$color">
        {t('venueSmart.device.pair.lead')}
      </Text>
      {scanning ? (
        <PairQrScanner onScanned={scanned} onClose={() => setScanning(false)} />
      ) : (
        <>
          <FormTextField
            control={control}
            name="code"
            label={t('venueSmart.device.pair.code')}
            keyboardType="number-pad"
            maxLength={CODE_LENGTH}
            digitsOnly
            required
          />
          <DuncitButton
            testID="pair-code-scan"
            label={t('venueSmart.device.pair.scan')}
            variant="outline"
            fullWidth
            icon={<MaterialIcons name="qr-code-scanner" size={20} color={accent} />}
            onPress={() => setScanning(true)}
          />
        </>
      )}
      <PairingNoteLine note={pairing.note} />
      {scanning ? null : (
        <DuncitButton
          testID="pair-code-next"
          label={t('venueSmart.device.pair.next')}
          size="lg"
          fullWidth
          loading={pairing.busy === 'preview'}
          onPress={() => fireAndForget(submit())}
        />
      )}
    </SurfaceCard>
  );
}
