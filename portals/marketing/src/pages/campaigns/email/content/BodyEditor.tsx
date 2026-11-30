import type { ReactNode } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { FormHelperText, Stack, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { DuncitRichTextInput } from '@duncit/rich-text';
import { useTranslation } from '@duncit/app-settings';
import { BODY_FIELD, EDITORS, type BodyField, type EmailCampaignValues, type EmailEditor } from '../email-campaign-form/email-campaign.types';
import { editorLabel } from '../email-copy';
import DesignBody from './DesignBody';
import MjmlBody from './MjmlBody';

interface Props {
  control: Control<EmailCampaignValues>;
  onVerify: (field: BodyField) => void;
}

interface EditorProps {
  editor: EmailEditor;
  value: string;
  onChange: (value: string) => void;
  onVerify: () => void;
}

/** The body, in the way that was chosen. */
function BodyInput({ editor, value, onChange, onVerify }: Readonly<EditorProps>): ReactNode {
  const { t } = useTranslation();
  switch (editor) {
    case 'CODE':
      return <MjmlBody value={value} onChange={onChange} onVerify={onVerify} />;
    case 'DESIGN':
      return <DesignBody value={value} onChange={onChange} />;
    case 'RICH':
      return <DuncitRichTextInput value={value} onChange={(html) => onChange(html)} ariaLabel={t('marketing.campaigns.email.body')} minHeight={320} imageFolder="/campaigns" />;
    default:
      return <TextField fullWidth multiline minRows={14} label={t('marketing.campaigns.email.body')} value={value} onChange={(event) => onChange(event.target.value)} />;
  }
}

/** What the email says, written as code, designed, as rich text or as plain text. Each way keeps what was written in it. */
export default function BodyEditor({ control, onVerify }: Readonly<Props>) {
  const { t } = useTranslation();
  const editor = useWatch({ control, name: 'editor' });
  const field = BODY_FIELD[editor];
  return (
    <Stack spacing={1.5}>
      <Controller
        control={control}
        name="editor"
        render={({ field: choice }) => (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={choice.value}
            // Pressing the one that is on answers null: it stays on.
            onChange={(_event, next: EmailEditor | null) => choice.onChange(next ?? choice.value)}
            aria-label={t('marketing.campaigns.email.writeAs')}
            sx={{ flexWrap: 'wrap' }}
          >
            {EDITORS.map((one) => (
              <ToggleButton key={one} value={one}>
                {editorLabel(t, one)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
      />
      <Controller
        key={editor}
        control={control}
        name={field}
        render={({ field: body, fieldState }) => (
          <Stack spacing={0.5}>
            <BodyInput editor={editor} value={body.value} onChange={body.onChange} onVerify={() => onVerify(field)} />
            {fieldState.error && (
              <FormHelperText error role="alert">
                {fieldState.error.message}
              </FormHelperText>
            )}
          </Stack>
        )}
      />
    </Stack>
  );
}
