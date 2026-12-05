import { Box, Typography } from '@mui/material';
import { ASK_DUNCIT_ARG_VALUE_KEYS, askDuncitActionRows, type AskDuncitArgValue } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * "What will change" on an approval card, as label and value rows read from
 * the server's preview (@duncit/utils askDuncitActionRows). A preview that is
 * not readable JSON is shown as it came, so nothing the person approves is ever
 * hidden from them.
 */
export default function ActionChanges({ preview }: Readonly<{ preview: string }>) {
  const { t } = useTranslation();
  const rows = askDuncitActionRows(preview);
  const shown = (value: AskDuncitArgValue) => (value.kind === 'text' ? value.text : t(ASK_DUNCIT_ARG_VALUE_KEYS[value.kind]));
  if (rows === null) {
    return (
      <Box component="pre" sx={{ m: 0, mb: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, typography: 'caption', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 160, overflow: 'auto' }}>
        {preview}
      </Box>
    );
  }
  if (!rows.length) return null;
  return (
    <Box sx={{ mb: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
      <Typography variant="overline" component="p" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
        {t('askDuncit.action.changes')}
      </Typography>
      <Box component="dl" data-testid="ask-duncit-action-changes" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, auto) minmax(0, 1fr)', columnGap: 1.5, rowGap: 0.5 }}>
        {rows.map((row) => (
          <Box key={row.key} sx={{ display: 'contents' }}>
            <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
              {row.label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, wordBreak: 'break-word' }}>
              {shown(row.value)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
