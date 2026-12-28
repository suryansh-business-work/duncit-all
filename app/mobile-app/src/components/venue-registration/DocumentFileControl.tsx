import { Linking } from 'react-native';
import { XStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  /** The document's type, so each row's buttons are told apart by a screen reader. */
  type: string;
  url: string;
  /** A verified document: viewable, never removed. */
  locked: boolean;
  uploading: boolean;
  onUpload: () => void;
  onRemove: () => void;
  testID: string;
}

/** One document's file: Upload until there is one, then open it or take it off. */
export function DocumentFileControl({
  type,
  url,
  locked,
  uploading,
  onUpload,
  onRemove,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const named = (label: string) => [label, type].filter(Boolean).join(', ');
  const uploaded = t('partners.common.uploaded');
  const upload = t('partners.registerVenuePage.uploadFile');
  const remove = t('partners.registerVenuePage.removeDocument');
  return (
    <XStack gap={8} flexWrap="wrap">
      {url ? (
        <DuncitButton
          testID={`${testID}-open`}
          label={uploaded}
          accessibilityLabel={named(uploaded)}
          variant="soft"
          size="sm"
          onPress={() => fireAndForget(Linking.openURL(url))}
        />
      ) : (
        <DuncitButton
          testID={`${testID}-upload`}
          label={upload}
          accessibilityLabel={named(upload)}
          variant="outline"
          tone="neutral"
          size="sm"
          loading={uploading}
          onPress={onUpload}
        />
      )}
      {locked ? null : (
        <DuncitButton
          testID={`${testID}-remove`}
          label={remove}
          accessibilityLabel={named(remove)}
          variant="ghost"
          tone="danger"
          size="sm"
          onPress={onRemove}
        />
      )}
    </XStack>
  );
}
