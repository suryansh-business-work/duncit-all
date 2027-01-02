import type { ReactNode } from 'react';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dotStatusSx, groupedListSx, iconDiscSx, neutralButtonSx, onPhone, softButtonSx, softGround, useIsPhone } from '../../src/common';
import { reportFiguresSx } from '../../src/common/phone';
import PhoneLook from '../../src/common/PhoneLook';
import { withPhoneLook } from '../../src/common/phoneTheme';
import { asPhone } from './phoneWidth';

afterEach(() => vi.unstubAllGlobals());

const theme = createTheme();
const PHONE = theme.breakpoints.down('sm');

describe('The phone look', () => {
  it('keeps every style behind the phone breakpoint', () => {
    expect(onPhone({ width: '100%' })(theme)).toEqual({ [PHONE]: { width: '100%' } });
    expect(Object.keys(dotStatusSx('success')(theme))).toEqual([PHONE]);
    expect(Object.keys(groupedListSx(theme))).toEqual([PHONE]);
    expect(Object.keys(iconDiscSx(theme))).toEqual([PHONE]);
    expect(Object.keys(softButtonSx(theme))).toEqual([PHONE]);
    expect(Object.keys(neutralButtonSx(theme))).toEqual([PHONE]);
    // A report figure's own tile styles come later in the sheet, so the row's must be the more specific.
    expect(JSON.stringify(reportFiguresSx(theme))).toContain('"&& > *"');
    expect(softGround(theme)).toBe(`var(--duncit-soft, ${theme.palette.action.hover})`);
  });

  it('adds its variants after the host’s own, all at phone width only', () => {
    const own = { props: {}, style: { opacity: 1 } };
    const host = createTheme({ components: { MuiCard: { variants: [own] } } });
    const look = withPhoneLook(host);
    expect(look.components?.MuiCard?.variants).toHaveLength(2);
    expect(look.components?.MuiCard?.variants?.[0]).toBe(own);
    for (const name of ['MuiCard', 'MuiCardContent', 'MuiChip', 'MuiToggleButtonGroup', 'MuiTabs'] as const) {
      expect(Object.keys(look.components?.[name]?.variants?.at(-1)?.style ?? {})).toEqual([PHONE]);
    }
    expect(host.components?.MuiCard?.variants).toHaveLength(1);
  });

  it('hands the tool the host theme with the look on it', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ThemeProvider theme={theme}>
        <PhoneLook>{children}</PhoneLook>
      </ThemeProvider>
    );
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.components?.MuiTabs?.variants).toHaveLength(1);
    expect(result.current.palette.primary.main).toBe(theme.palette.primary.main);
  });

  it('knows a phone-width screen', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;
    expect(renderHook(() => useIsPhone(), { wrapper }).result.current).toBe(false);
    asPhone();
    expect(renderHook(() => useIsPhone(), { wrapper }).result.current).toBe(true);
  });
});
