import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

export interface TaxRuleProps {
  /** Translation key of the Act or notification behind the setting. */
  rule?: string;
  /** Translation keys of what is risky about the values typed; `null` is none. */
  warnings?: readonly (string | null)[];
  /** What the warning sentences are filled with. */
  vars?: Readonly<Record<string, string | number>>;
}

/** The rule a tax setting follows, then a warning for each risky value in it. */
export default function TaxRule({ rule, warnings = [], vars }: Readonly<TaxRuleProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      {rule && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(rule)}
        </Typography>
      )}
      {warnings.map(
        (warning) =>
          warning && (
            <Alert key={warning} severity="warning">
              {t(warning, { vars: { ...vars } })}
            </Alert>
          )
      )}
    </Stack>
  );
}
