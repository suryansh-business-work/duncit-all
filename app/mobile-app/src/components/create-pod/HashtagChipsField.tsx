import { useState } from 'react';
import { Controller } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodForm } from './create-pod.types';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** Splits the stored hashtag text into clean tags (no #, no blanks). */
export const parseHashtags = (text: string): string[] =>
  Array.from(
    new Set(
      text
        .split(/[\s,]+/)
        .map((item) => item.replace(/^#/, '').trim())
        .filter(Boolean),
    ),
  );

const serializeHashtags = (tags: string[]): string => tags.map((tag) => `#${tag}`).join(' ');

interface Props {
  form: CreatePodForm;
}

/** Hashtags as removable chips — type a tag and submit (or end with a space/
 * comma) to add it. Serializes back into pod_hashtag_text, same as mWeb. */
export function HashtagChipsField({ form }: Readonly<Props>) {
  const { onPrimary } = useThemeColors();
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const hashtags = t('mweb.createPod.hashtagsLabel');

  return (
    <Controller
      control={form.control}
      name="pod_hashtag_text"
      render={({ field }) => {
        const tags = parseHashtags(field.value ?? '');
        const commit = (text: string) => {
          const next = parseHashtags(text);
          if (next.length === 0) return;
          field.onChange(serializeHashtags([...tags, ...next]));
          setDraft('');
        };
        const removeTag = (tag: string) => {
          field.onChange(serializeHashtags(tags.filter((item) => item !== tag)));
        };
        const onChangeText = (text: string) => {
          // A trailing space/comma commits the tag immediately, like mWeb.
          if (/[\s,]$/.test(text)) commit(text);
          else setDraft(text);
        };
        return (
          <YStack gap={8}>
            <Text fontSize={14} fontWeight="500" color="$color">
              {hashtags}
            </Text>
            {tags.length > 0 ? (
              <XStack gap={layout.chipGap} flexWrap="wrap">
                {tags.map((tag) => (
                  <XStack
                    key={tag}
                    testID={`hashtag-chip-${tag}`}
                    alignItems="center"
                    gap={4}
                    borderRadius={999}
                    minHeight={layout.chipHeight}
                    paddingHorizontal={12}
                    backgroundColor="$primary"
                  >
                    <Text fontSize={13} fontWeight="600" color="$onPrimary">
                      #{tag}
                    </Text>
                    <XStack
                      testID={`hashtag-remove-${tag}`}
                      tabIndex={0}
                      role="button"
                      aria-label={t('mweb.createPod.removeTag', { vars: { tag } })}
                      onPress={() => removeTag(tag)}
                      pressStyle={PRESS_STYLE.row}
                    >
                      <MaterialIcons name="close" size={13} color={onPrimary} />
                    </XStack>
                  </XStack>
                ))}
              </XStack>
            ) : null}
            <Input
              testID="field-pod_hashtag_text"
              size="$4"
              backgroundColor="$surface"
              color="$color"
              placeholderTextColor="$muted"
              borderColor="$borderColor"
              placeholder={t('mweb.createPod.hashtagsPlaceholder')}
              value={draft}
              onChangeText={onChangeText}
              onSubmitEditing={() => commit(draft)}
              onBlur={() => commit(draft)}
              autoCapitalize="none"
              aria-label={hashtags}
            />
            <Text fontSize={12} color="$muted">
              {t('mweb.createPod.hashtagsHint')}
            </Text>
          </YStack>
        );
      }}
    />
  );
}
