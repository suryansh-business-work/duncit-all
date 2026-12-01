import { Image } from 'react-native';
import { useController } from 'react-hook-form';
import { Label, Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { Glyph } from '@/components/mobile/Glyph';
import { IconButton } from '@/components/mobile/IconButton';
import { RADII } from '@/constants/design';
import { AiMonitoringChip } from '@/features/ai-monitoring/AiMonitoringChip';
import { useLeadUpload } from '@/features/leads/editor/useLeadUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { fieldTestId, listOf, textOf, type LeadFieldProps } from './fieldProps';

const PREVIEW = 88;
const FILL = { width: '100%', height: '100%' } as const;
const SCOPE = 'crm-app/leadEditor';

function UploadError({ error, testID }: Readonly<{ error: string | null; testID: string }>) {
  if (!error) return null;
  return (
    <Text color="$danger" fontSize="$2" role="alert" testID={testID}>
      {error}
    </Text>
  );
}

/** One picture (a logo, a profile photo): uploaded to the portal's folder, its URL kept on the lead. */
export function ImageControl({ field, control }: Readonly<LeadFieldProps<'image'>>) {
  const { t } = useTranslation();
  const { field: bound } = useController({ control, name: field.name as never });
  const { busy, error, upload } = useLeadUpload({
    folder: field.folder,
    media: 'image',
    multiple: false,
  });
  const url = textOf(bound.value);
  const testID = fieldTestId(field.name);
  const label = t(field.labelKey);
  const choose = async () => {
    const [stored] = await upload();
    if (stored) bound.onChange(stored);
  };
  return (
    <YStack gap="$2">
      <Label fontWeight="600">{label}</Label>
      <XStack gap="$3" alignItems="center">
        <YStack
          width={PREVIEW}
          height={PREVIEW}
          borderRadius={field.shape === 'circle' ? PREVIEW / 2 : RADII.md}
          borderWidth={1}
          borderColor="$borderColor"
          backgroundColor="$soft"
          overflow="hidden"
          alignItems="center"
          justifyContent="center"
        >
          {url ? (
            <Image
              source={{ uri: url }}
              style={FILL}
              resizeMode="cover"
              accessibilityLabel={label}
              testID={`${testID}-preview`}
            />
          ) : (
            <Glyph icon={{ name: 'image' }} ink="muted" />
          )}
        </YStack>
        <YStack flex={1} gap="$2">
          <DuncitButton
            label={url ? t('crmApp.editor.replaceImage') : t('crmApp.editor.uploadImage')}
            onPress={() => fireAndForget(choose(), logs.crmApp, SCOPE, 'uploadImage')}
            variant="outline"
            size="sm"
            loading={busy}
            testID={`${testID}-upload`}
          />
          {url ? (
            <DuncitButton
              label={t('crmApp.editor.removeImage')}
              onPress={() => bound.onChange('')}
              variant="ghost"
              tone="danger"
              size="sm"
              testID={`${testID}-remove`}
            />
          ) : null}
        </YStack>
      </XStack>
      <AiMonitoringChip />
      {field.hintKey ? (
        <Text color="$muted" fontSize="$2">
          {t(field.hintKey)}
        </Text>
      ) : null}
      <UploadError error={error} testID={`${testID}-error`} />
    </YStack>
  );
}

/** Several pictures or videos (a venue's): picked together, uploaded one by one, each removable. */
export function MediaControl({ field, control }: Readonly<LeadFieldProps<'media'>>) {
  const { t } = useTranslation();
  const { field: bound } = useController({ control, name: field.name as never });
  const { busy, error, upload } = useLeadUpload({
    folder: field.folder,
    media: field.media,
    multiple: true,
  });
  const urls = listOf(bound.value);
  const testID = fieldTestId(field.name);
  const label = t(field.labelKey);
  const add = async () => {
    const stored = await upload();
    if (stored.length > 0) bound.onChange([...urls, ...stored]);
  };
  return (
    <YStack gap="$2" testID={testID}>
      <Label fontWeight="600">{label}</Label>
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <DuncitButton
          label={
            field.media === 'video' ? t('crmApp.editor.addVideos') : t('crmApp.editor.addImages')
          }
          onPress={() => fireAndForget(add(), logs.crmApp, SCOPE, 'uploadMedia')}
          variant="outline"
          size="sm"
          loading={busy}
          testID={`${testID}-upload`}
        />
        <AiMonitoringChip />
      </XStack>
      {urls.length > 0 ? (
        <XStack gap="$2" flexWrap="wrap">
          {urls.map((url, index) => (
            <XStack
              key={url}
              width={PREVIEW}
              height={PREVIEW}
              borderRadius={RADII.sm}
              borderWidth={1}
              borderColor="$borderColor"
              backgroundColor="$soft"
              overflow="hidden"
              alignItems="center"
              justifyContent="center"
              testID={`${testID}-${index}`}
            >
              {field.media === 'video' ? (
                <Glyph icon={{ name: 'videocam' }} ink="muted" />
              ) : (
                <Image source={{ uri: url }} style={FILL} resizeMode="cover" />
              )}
              <YStack position="absolute" top={0} right={0} backgroundColor="$surface">
                <IconButton
                  icon={{ name: 'close' }}
                  label={t('crmApp.editor.removeNth', { vars: { label, n: index + 1 } })}
                  onPress={() => bound.onChange(urls.filter((other) => other !== url))}
                  testID={`${testID}-${index}-remove`}
                />
              </YStack>
            </XStack>
          ))}
        </XStack>
      ) : null}
      {field.hintKey ? (
        <Text color="$muted" fontSize="$2">
          {t(field.hintKey)}
        </Text>
      ) : null}
      <UploadError error={error} testID={`${testID}-error`} />
    </YStack>
  );
}
