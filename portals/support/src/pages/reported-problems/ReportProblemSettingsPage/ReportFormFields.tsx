import { Box, FormControlLabel, FormHelperText, Stack, Switch, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

type PromptProps = Readonly<{
  question: string;
  helperText: string;
  minLength: number;
  onQuestion: (next: string) => void;
  onHelperText: (next: string) => void;
  onMinLength: (next: number) => void;
}>;

/** The message box a reporter fills in: its label, its guidance and its shortest length. */
export function PromptFields({ question, helperText, minLength, onQuestion, onHelperText, onMinLength }: PromptProps) {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {t('support.problemSettings.prompt')}
      </Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
        <TextField
          size="small"
          label={t('support.problemSettings.question')}
          helperText={t('support.problemSettings.questionHint')}
          value={question}
          onChange={(event) => onQuestion(event.target.value)}
          fullWidth
        />
        <TextField
          size="small"
          label={t('support.problemSettings.helperText')}
          helperText={t('support.problemSettings.helperTextHint')}
          value={helperText}
          onChange={(event) => onHelperText(event.target.value)}
          fullWidth
        />
        <TextField
          size="small"
          type="number"
          label={t('support.problemSettings.minCharacters')}
          helperText={t('support.problemSettings.minCharactersHint')}
          value={minLength}
          onChange={(event) => onMinLength(Number(event.target.value) || 1)}
          sx={{ minWidth: 180 }}
        />
      </Stack>
    </>
  );
}

type ScreenshotProps = Readonly<{
  allowed: boolean;
  max: number;
  onAllowed: (next: boolean) => void;
  onMax: (next: number) => void;
}>;

/** Whether a report may carry screenshots, and how many. */
export function ScreenshotFields({ allowed, max, onAllowed, onMax }: ScreenshotProps) {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {t('support.problemSettings.screenshots')}
      </Typography>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Box>
          <FormControlLabel
            control={
              <Switch
                checked={allowed}
                onChange={(event) => onAllowed(event.target.checked)}
                slotProps={{ input: { 'aria-describedby': 'problem-settings-screenshots-hint' } }}
                data-testid="problem-settings-allow-screenshots"
              />
            }
            label={t('support.problemSettings.allowScreenshots')}
          />
          <FormHelperText id="problem-settings-screenshots-hint">
            {t('support.problemSettings.allowScreenshotsHint')}
          </FormHelperText>
        </Box>
        <TextField
          size="small"
          type="number"
          label={t('support.problemSettings.maxScreenshots')}
          helperText={t('support.problemSettings.maxScreenshotsHint')}
          value={max}
          disabled={!allowed}
          onChange={(event) => onMax(Number(event.target.value) || 1)}
          slotProps={{ htmlInput: { 'data-testid': 'problem-settings-max-screenshots' } }}
          sx={{ maxWidth: 200 }}
        />
      </Stack>
    </>
  );
}
