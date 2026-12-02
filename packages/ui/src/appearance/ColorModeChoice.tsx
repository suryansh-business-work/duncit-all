import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import BrightnessAutoRoundedIcon from '@mui/icons-material/BrightnessAutoRounded';
import { colorModeName } from '@duncit/app-settings';
import { useTranslation } from '../i18n/useTranslation';

export type ColorModeChoiceValue = 'light' | 'dark' | 'system';

export interface ColorModeChoiceProps {
  value: ColorModeChoiceValue;
  onChange: (mode: ColorModeChoiceValue) => void;
  /** A festive look pins the mode: the choice shows but cannot change. */
  disabled?: boolean;
  /** Accessible name of the group. Defaults to "Mode". */
  label?: string;
  testIdPrefix?: string;
}

const OPTIONS = [
  { value: 'light', icon: <LightModeRoundedIcon fontSize="small" /> },
  { value: 'dark', icon: <DarkModeRoundedIcon fontSize="small" /> },
  { value: 'system', icon: <BrightnessAutoRoundedIcon fontSize="small" /> },
] as const;

/**
 * Light · Dark · System as one segmented control: Sidebar → Appearance on
 * mWeb, the CRM portal's appearance menu, and Admin → Branding's default mode.
 * Every segment is labelled, 44px tall, and keeps one choice selected.
 */
export function ColorModeChoice({
  value,
  onChange,
  disabled = false,
  label,
  testIdPrefix = 'color-mode',
}: Readonly<ColorModeChoiceProps>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      fullWidth
      value={value}
      disabled={disabled}
      aria-label={label ?? t('ui.appearance.mode')}
      // A second click on the chosen segment answers null; keep the current mode.
      onChange={(_, next: ColorModeChoiceValue | null) => {
        if (next) onChange(next);
      }}
      sx={{ '& .MuiToggleButton-root': { minHeight: 44, gap: 0.75, fontWeight: 600, textTransform: 'none' } }}
    >
      {OPTIONS.map((option) => (
        <ToggleButton key={option.value} value={option.value} data-testid={`${testIdPrefix}-${option.value}`}>
          {option.icon}
          {colorModeName(t, option.value)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
