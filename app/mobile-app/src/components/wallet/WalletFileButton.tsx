import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { useThemeColors } from '@/hooks/useThemeColors';

export interface WalletFile {
  content_base64: string;
  filename: string;
  mime: string;
}

interface Props {
  testID: string;
  label: string;
  failedLabel: string;
  /** Runs the query that answers this entry's file. */
  fetchFile: () => Promise<WalletFile>;
  /** The caller logs it under its own action. */
  onError: (error: unknown) => void;
}

/** A download under one wallet entry, handed to the share sheet and saying so
 * when it cannot. Twin of mWeb's PayoutStatementButton in @duncit/ui (rule 27). */
export function WalletFileButton({
  testID,
  label,
  failedLabel,
  fetchFile,
  onError,
}: Readonly<Props>) {
  const { color: ink } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const file = await fetchFile();
      const shared = await shareBase64File(file.content_base64, file.filename, file.mime);
      if (!shared) throw new Error('the file could not be shared');
    } catch (error) {
      onError(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <YStack marginTop={4}>
      <XStack>
        <DuncitButton
          testID={testID}
          label={label}
          variant="ghost"
          tone="neutral"
          size="sm"
          loading={busy}
          icon={<MaterialIcons name="download" size={16} color={ink} />}
          onPress={() => {
            download().catch(() => undefined);
          }}
        />
      </XStack>
      {failed ? (
        <Text testID={`${testID}-error`} role="alert" fontSize={12} color="$danger">
          {failedLabel}
        </Text>
      ) : null}
    </YStack>
  );
}
