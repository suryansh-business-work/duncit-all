import { Chip, Stack, Switch, Typography } from '@mui/material';
import type { StudioOptionItem } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { StudioOptionFlag } from './queries';

export interface StudioOptionFlagRowProps {
  option: StudioOptionItem;
  flagKey: string;
  /** The stored flag; absent while the server has not seeded it. */
  flag: StudioOptionFlag | undefined;
  busy: boolean;
  onChange: (option: StudioOptionItem, flag: StudioOptionFlag, enabled: boolean) => void;
}

/** One Studio option: its title and hint as partners see them, its flag key, and the switch. */
export function StudioOptionFlagRow({ option, flagKey, flag, busy, onChange }: Readonly<StudioOptionFlagRowProps>) {
  const { t } = useTranslation();
  const name = t(option.labelKey);
  const hidden = flag?.enabled === false;

  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ py: 1.5, alignItems: 'center', justifyContent: 'space-between' }}
      data-testid={`studio-flag-${flagKey}`}
    >
      <Stack spacing={0.25} sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body1" sx={{ fontWeight: 'fontWeightMedium' }}>
            {name}
          </Typography>
          {hidden && <Chip size="small" label={t('shell.studioFlags.hidden')} />}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {t(option.hintKey)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {flag ? t('shell.studioFlags.flagKey', { vars: { key: flagKey } }) : t('shell.studioFlags.notCreated')}
        </Typography>
      </Stack>
      <Switch
        checked={flag?.enabled === true}
        disabled={!flag || busy}
        onChange={(event) => {
          if (flag) onChange(option, flag, event.target.checked);
        }}
        slotProps={{ input: { 'aria-label': t('shell.studioFlags.switchLabel', { vars: { option: name } }) } }}
      />
    </Stack>
  );
}
