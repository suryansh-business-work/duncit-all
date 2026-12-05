import { useMemo } from 'react';
import { Alert, MenuItem, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import { MEDIA_KIND_KEYS } from '../../labels';
import { CAPTION_LIMIT, MEDIA_KINDS, TEXT_LIMIT, type MediaKind } from '../../limits';
import type { ConfigProps } from './config-props';
import { sendMediaSchema, sendTextSchema, type SendMediaValues, type SendTextValues } from './bot-schemas';
import { str } from './schemas';
import { useNodeForm } from './useNodeForm';

/** Shown on a send step while the bot has no WhatsApp number that can send. */
function NotConfigured({ configured }: Readonly<{ configured: boolean }>) {
  const { t } = useTranslation();
  return configured ? null : <Alert severity="warning">{t('ai.automation.inspector.bot.notConfigured')}</Alert>;
}

/** Send a message — one plain WhatsApp text, no template. */
export function SendTextConfig({ nodeId, config, options, onChange }: Readonly<ConfigProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => sendTextSchema(t), [t]);
  const values: SendTextValues = { text: str(config.text) };
  const { control } = useNodeForm(nodeId, schema, values, (next) => onChange({ ...config, ...next }));
  return (
    <Stack spacing={2}>
      <NotConfigured configured={options.whatsapp_configured} />
      <RhfTextField
        control={control}
        name="text"
        label={t('ai.automation.inspector.text.label')}
        hint={t('ai.automation.inspector.text.hint')}
        size="small"
        multiline
        minRows={4}
        required
        slotProps={{ htmlInput: { maxLength: TEXT_LIMIT } }}
      />
    </Stack>
  );
}

const mediaKindOf = (value: unknown): MediaKind => MEDIA_KINDS.find((kind) => kind === str(value)) ?? 'IMAGE';

/** Send media — an image, video, audio or document, by link. */
export function SendMediaConfig({ nodeId, config, options, onChange }: Readonly<ConfigProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => sendMediaSchema(t), [t]);
  const values: SendMediaValues = {
    media_kind: mediaKindOf(config.media_kind),
    media_url: str(config.media_url),
    caption: str(config.caption),
    file_name: str(config.file_name),
  };
  const { control, watch } = useNodeForm(nodeId, schema, values, (next) => onChange({ ...config, ...next }));
  const kind = watch('media_kind');
  return (
    <Stack spacing={2}>
      <NotConfigured configured={options.whatsapp_configured} />
      <RhfTextField control={control} name="media_kind" select label={t('ai.automation.inspector.media.kind')} size="small">
        {MEDIA_KINDS.map((value) => (
          <MenuItem key={value} value={value}>
            {t(MEDIA_KIND_KEYS[value])}
          </MenuItem>
        ))}
      </RhfTextField>
      <RhfTextField
        control={control}
        name="media_url"
        label={t('ai.automation.inspector.media.url')}
        hint={t('ai.automation.inspector.media.urlHint')}
        size="small"
        required
      />
      {kind !== 'AUDIO' && (
        <RhfTextField
          control={control}
          name="caption"
          label={t('ai.automation.inspector.media.caption')}
          hint={t('ai.automation.inspector.media.captionHint')}
          size="small"
          multiline
          minRows={2}
          slotProps={{ htmlInput: { maxLength: CAPTION_LIMIT } }}
        />
      )}
      {kind === 'DOCUMENT' && (
        <RhfTextField
          control={control}
          name="file_name"
          label={t('ai.automation.inspector.media.fileName')}
          hint={t('ai.automation.inspector.media.fileNameHint')}
          size="small"
        />
      )}
    </Stack>
  );
}
