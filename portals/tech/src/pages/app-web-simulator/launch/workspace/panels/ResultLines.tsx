import { Stack, Typography } from '@mui/material';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../../../shared/labels';
import { STEP_ACTION_KEY } from '../../../scenarios/labels';

export interface ResultLine {
  index: number;
  action: string;
  ok: boolean;
  code: string;
  message: string;
}

/** How each step went, in order. */
export default function ResultLines({ lines }: Readonly<{ lines: readonly ResultLine[] }>) {
  const { t } = useTranslation();
  return (
    <Stack component="ol" spacing={0.75} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {lines.map((line) => (
        <Stack component="li" key={line.index} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          {line.ok ? (
            <CheckCircleOutlinedIcon fontSize="small" color="success" titleAccess={t('simulator.result.ok')} />
          ) : (
            <ErrorOutlinedIcon fontSize="small" color="error" titleAccess={t('simulator.result.failed')} />
          )}
          <Stack sx={{ minWidth: 0 }}>
            <Typography variant="body2">
              {t('simulator.steps.line', { vars: { number: String(line.index + 1), action: labelOf(STEP_ACTION_KEY, line.action, t) } })}
            </Typography>
            {!line.ok && (
              <Typography variant="caption" sx={{ color: 'error.main', wordBreak: 'break-word' }}>
                {line.message || line.code}
              </Typography>
            )}
          </Stack>
        </Stack>
      ))}
    </Stack>
  );
}
