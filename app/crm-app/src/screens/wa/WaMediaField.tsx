import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import { MOBILE } from '@/constants/design';
import { AiMonitoringChip } from '@/features/ai-monitoring/AiMonitoringChip';
import { useWaAttach } from '@/features/wa/useWaAttach';
import { NO_MEDIA, type WaMediaValue } from '@/features/wa/waMedia';
import { useTranslation } from '@/hooks/useTranslation';
import { WaAttached } from './WaAttached';
import { WaAttachSheet } from './WaAttachSheet';

interface Props {
  value: WaMediaValue;
  onChange: (value: WaMediaValue) => void;
  error?: string;
}

/** One file of a bulk message: pick, upload to a public link, preview, remove. */
export function WaMediaField({ value, onChange, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const attach = useWaAttach(onChange);
  const shown = attach.problem ?? error;
  const label = value.media_url ? t('crmWaGen.media.replace') : t('crmWaGen.media.attach');
  const uploading = t('crmWaGen.media.uploading', { vars: { pct: attach.percent } });
  return (
    <YStack gap="$2" testID="wa-media">
      <DuncitButton
        label={attach.uploading ? uploading : label}
        icon={
          <MaterialIcons name="attach-file" size={MOBILE.iconSm} color={theme.accentText?.val} />
        }
        onPress={attach.choose}
        variant="outline"
        size="sm"
        disabled={attach.uploading}
        testID="wa-media-pick"
      />
      <Text color="$muted" fontSize="$2">
        {t('crmWaGen.media.hint')}
      </Text>
      {attach.uploading ? (
        <ProgressLine value={attach.percent} label={uploading} testID="wa-media-progress" />
      ) : null}
      <AiMonitoringChip />
      <WaAttached
        value={value}
        onRemove={() => {
          attach.forget();
          onChange(NO_MEDIA);
        }}
      />
      {shown ? (
        <Text color="$danger" role="alert" testID="wa-media-error">
          {shown}
        </Text>
      ) : null}
      <WaAttachSheet attach={attach} />
    </YStack>
  );
}
