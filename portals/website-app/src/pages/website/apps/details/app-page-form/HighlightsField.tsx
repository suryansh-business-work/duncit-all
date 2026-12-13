import { FormHelperText, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { APP_PAGE_HIGHLIGHT_MAX, APP_PAGE_HIGHLIGHTS_MAX } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import type { ListError } from './app-page.types';

interface Props {
  value: string[];
  error: ListError;
  onChange: (next: string[]) => void;
}

/** The page's short points: one line each, added and removed in place, up to APP_PAGE_HIGHLIGHTS_MAX. */
export default function HighlightsField({ value, error, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const replace = (index: number, text: string) => onChange(value.map((item, at) => (at === index ? text : item)));

  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2" component="h3">
        {t('websiteApp.apps.page.highlights')}
      </Typography>
      {value.map((item, index) => {
        const n = index + 1;
        return (
          // Highlights have no id; their position is what the page shows.
          <Stack key={index} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <TextField
              fullWidth
              size="small"
              label={t('websiteApp.apps.page.highlight', { vars: { n } })}
              value={item}
              error={!!error?.[index]?.message}
              helperText={error?.[index]?.message}
              onChange={(event) => replace(index, event.target.value)}
              slotProps={{ htmlInput: { maxLength: APP_PAGE_HIGHLIGHT_MAX } }}
            />
            <DuncitIconButton
              aria-label={t('websiteApp.apps.page.removeHighlight', { vars: { n } })}
              onClick={() => onChange(value.filter((_, at) => at !== index))}
            >
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        );
      })}
      <div>
        <DuncitButton variant="outlined" size="small" startIcon={<AddIcon />} disabled={value.length >= APP_PAGE_HIGHLIGHTS_MAX} onClick={() => onChange([...value, ''])}>
          {t('websiteApp.apps.page.addHighlight')}
        </DuncitButton>
      </div>
      <FormHelperText error={!!error?.message} role={error?.message ? 'alert' : undefined}>
        {error?.message ?? t('websiteApp.apps.page.highlightsHint', { vars: { max: APP_PAGE_HIGHLIGHTS_MAX } })}
      </FormHelperText>
    </Stack>
  );
}
