import { Box, ButtonBase, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { colorThemeName } from '@duncit/app-settings';
import { useTranslation } from '../i18n/useTranslation';

/** One theme in the picker: its catalogue id and the fill its swatch shows. */
export interface ColorThemeSwatch {
  id: string;
  /** The theme's CTA fill (white text clears 4.5:1 on it), from `@duncit/auth-tokens`. */
  color: string;
}

interface CommonProps {
  themes: readonly ColorThemeSwatch[];
  /** Accessible name of the group. Defaults to "Colour theme". */
  label?: string;
  disabled?: boolean;
  /** Prefix for each swatch's test id: `<prefix>-<id>`. */
  testIdPrefix?: string;
}

interface SingleProps extends CommonProps {
  multiple?: false;
  value: string;
  onChange: (id: string) => void;
}

interface MultipleProps extends CommonProps {
  multiple: true;
  value: readonly string[];
  onChange: (ids: string[]) => void;
  /** Ids that stay selected and cannot be switched off (the default theme). */
  locked?: readonly string[];
}

export type ColorThemeSwatchesProps = SingleProps | MultipleProps;

/**
 * The colour-theme swatches: Sidebar → Appearance on mWeb, the CRM portal's
 * appearance menu, and Admin → Branding (the default theme, and with
 * `multiple` the themes offered). Each swatch is a 44px target with its name
 * under it, so the choice never rests on colour alone (WCAG 1.4.1); a check
 * marks the chosen one. Single choice is a radio group, multiple a set of
 * checkboxes. Native twin: the Tamagui pickers in the member and CRM apps,
 * which read the same `ui.colorTheme.*` names.
 */
export function ColorThemeSwatches(props: Readonly<ColorThemeSwatchesProps>) {
  const { t } = useTranslation();
  const { themes, label, disabled = false, testIdPrefix = 'color-theme' } = props;
  const isOn = (id: string) => (props.multiple ? props.value.includes(id) : props.value === id);
  const isLocked = (id: string) => (props.multiple ? (props.locked ?? []).includes(id) : false);

  const choose = (id: string) => {
    if (!props.multiple) {
      props.onChange(id);
      return;
    }
    // A locked swatch is a disabled button, so it never reaches here.
    const next = isOn(id) ? props.value.filter((v) => v !== id) : [...props.value, id];
    // Keep catalogue order whatever order they were clicked in.
    props.onChange(themes.map((theme) => theme.id).filter((v) => next.includes(v)));
  };

  return (
    <Box
      role={props.multiple ? 'group' : 'radiogroup'}
      aria-label={label ?? t('ui.appearance.colourTheme')}
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: 1.5 }}
    >
      {themes.map((theme) => {
        const on = isOn(theme.id);
        const name = colorThemeName(t, theme.id);
        return (
          <ButtonBase
            key={theme.id}
            data-testid={`${testIdPrefix}-${theme.id}`}
            role={props.multiple ? 'checkbox' : 'radio'}
            aria-checked={on}
            aria-label={name}
            disabled={disabled || isLocked(theme.id)}
            onClick={() => choose(theme.id)}
            sx={{
              flexDirection: 'column',
              gap: 0.75,
              py: 0.5,
              borderRadius: 2,
              color: on ? 'text.primary' : 'text.secondary',
              '&.Mui-disabled': { opacity: isLocked(theme.id) ? 1 : 0.5 },
              '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'accent.main', outlineOffset: 2 },
            }}
          >
            <Box
              aria-hidden
              data-selected={on}
              sx={{
                p: '3px',
                borderRadius: '50%',
                border: '2px solid',
                borderColor: on ? 'accent.main' : 'transparent',
                transition: 'border-color .18s ease',
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
              }}
            >
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  bgcolor: theme.color,
                  color: 'common.white',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {on ? <CheckRoundedIcon fontSize="small" /> : null}
              </Box>
            </Box>
            <Typography component="span" sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2, textAlign: 'center' }}>
              {name}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
