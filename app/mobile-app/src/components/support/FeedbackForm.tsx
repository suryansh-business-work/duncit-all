import { useEffect, useState } from 'react';
import { Input, Spinner, Text, XStack, YStack } from 'tamagui';

import { MediaUploadField } from '@/components/create-pod/MediaUploadField';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedScroll } from '@/components/PinnedScroll';
import { SurfaceCard } from '@/components/SurfaceCard';
import { FieldLabel } from '@/components/support/FieldLabel';
import { useReportProblemConfig } from '@/hooks/useReportProblemConfig';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { useLoadingRegion } from '@/components/Skeleton';
import { hitSlopFor } from '@/utils/hit-slop';

interface FeedbackValues {
  category: string;
  message: string;
  media_urls: string[];
}

interface Props {
  submitting?: boolean;
  errorMessage?: string;
  onSubmit: (values: FeedbackValues) => void;
}

/**
 * Report-a-problem / feedback form — category chips, the message, screenshots
 * and submit.
 *
 * The chips and the prompt come from the SERVER now, not a hardcoded list:
 * Support edits them in the portal, so adding a category no longer needs a
 * release. Screenshots matter more here than anywhere else in the app — a
 * picture of the broken screen is most of a bug report — so the picker is part
 * of the form rather than an afterthought. Submit is pinned to the foot of the
 * screen, so the form owns the scroll that keeps room for it.
 */
export function FeedbackForm({ submitting, errorMessage, onSubmit }: Readonly<Props>) {
  const loadingRegion = useLoadingRegion();
  const { t } = useTranslation();
  const { config, loading } = useReportProblemConfig();
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [mediaText, setMediaText] = useState('');
  const [error, setError] = useState('');

  // Default to the first chip the server offers, once it has answered. Not a
  // constant: which chips exist is now configuration.
  useEffect(() => {
    const first = config.categories[0];
    if (!category && first) setCategory(first.label);
  }, [category, config.categories]);

  const mediaUrls = mediaText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const submit = () => {
    if (!category) {
      setError(t('mweb.support.pickACategory'));
      return;
    }
    if (message.trim().length < config.message_min_length) {
      setError(`Please describe it in at least ${config.message_min_length} characters.`);
      return;
    }
    setError('');
    onSubmit({ category, message: message.trim(), media_urls: mediaUrls });
  };

  return (
    <PinnedScroll
      barTestID="feedback-send-bar"
      bar={
        <>
          {error || errorMessage ? (
            <Text role="alert" testID="feedback-error" color="$danger" fontSize={12}>
              {error || errorMessage}
            </Text>
          ) : null}
          <DuncitButton
            testID="feedback-submit"
            label={submitting ? 'Sending…' : 'Send feedback'}
            onPress={submit}
            disabled={submitting}
            size="lg"
            fullWidth
          />
        </>
      }
    >
      <SurfaceCard testID="feedback-form" gap={16}>
        <YStack gap={8}>
          <FieldLabel>{t('mweb.common.category')}</FieldLabel>
          {loading && config.categories.length === 0 ? (
            <Spinner
              {...loadingRegion}
              testID="feedback-cats-loading"
              size="small"
              color="$primary"
            />
          ) : (
            <XStack gap={8} flexWrap="wrap">
              {config.categories.map((option) => {
                const selected = option.label === category;
                return (
                  <XStack
                    hitSlop={hitSlopFor(36)}
                    key={option.key || option.label}
                    testID={`feedback-cat-${option.label}`}
                    role="button"
                    tabIndex={0}
                    aria-label={option.label}
                    aria-pressed={selected}
                    accessibilityState={{ selected }}
                    onPress={() => setCategory(option.label)}
                    height={36}
                    alignItems="center"
                    paddingHorizontal={12}
                    borderRadius={999}
                    backgroundColor={selected ? '$primary' : '$soft'}
                    pressStyle={PRESS_STYLE.control}
                  >
                    <Text fontWeight="600" fontSize={13} color={selected ? '$onPrimary' : '$color'}>
                      {option.label}
                    </Text>
                  </XStack>
                );
              })}
            </XStack>
          )}
        </YStack>

        <YStack gap={4}>
          <FieldLabel>{config.message_label}</FieldLabel>
          <Input
            testID="feedback-message"
            aria-label={t('mweb.common.message')}
            placeholder={t('mweb.common.describeTheProblemOrShareYour')}
            placeholderTextColor="$muted"
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            backgroundColor="$surface"
            borderColor="$inputBorder"
            borderRadius={14}
          />
          <Text fontSize={11} color="$muted">
            {config.message_hint}
          </Text>
        </YStack>

        {config.allow_media ? (
          <MediaUploadField
            value={mediaText}
            onChange={setMediaText}
            label={t('mweb.common.screenshotsOptional')}
            folder="/feedback"
            deviceOnly
            pickerTitle={t('mweb.common.addScreenshots')}
          />
        ) : null}
      </SurfaceCard>
    </PinnedScroll>
  );
}
