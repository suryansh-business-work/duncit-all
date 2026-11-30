import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { priceText, warningSeverity, warningText } from './format';
import type { ModelView } from './queries';

/** A model's live price and every warning about it, in full sentences. */
export function ModelNotice({ model }: Readonly<{ model: ModelView }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} data-testid="model-notice">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {priceText(model, t)}
      </Typography>
      {model.warnings.map((warning) => (
        <Alert key={warning.code} severity={warningSeverity(warning.code)} variant="outlined" sx={{ py: 0 }}>
          {warningText(warning, model, t)}
        </Alert>
      ))}
    </Stack>
  );
}
