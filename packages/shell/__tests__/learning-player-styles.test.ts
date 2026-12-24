/** The styles for what is drawn over the picture: the dark wash, the panel, the icons and the menu. */
import { createTheme, type SxProps, type Theme } from '@mui/material/styles';
import { tokens } from '@duncit/theme';
import { describe, expect, it } from 'vitest';
import { iconOnPicture, menuPaperSx, overPicture, scrim, scrimFade } from '../src/learning-player/learningStyles';

/** An sx object as plain keys, so each rule can be read. */
const rules = (sx: SxProps<Theme>) => Object.fromEntries(Object.entries(sx));

const light = createTheme();
const dark = createTheme({ palette: { mode: 'dark' } });
const wash = `rgba(0, 0, 0, ${tokens.shadow.scrim.dark})`;

describe('scrim', () => {
  it('is black at the design scrim strength, in either colour mode', () => {
    expect(scrim(light)).toBe(wash);
    expect(scrim(dark)).toBe(wash);
  });
});

describe('scrimFade', () => {
  it('fades from the wash to nothing, upward or downward', () => {
    expect(scrimFade(light, 'to top')).toBe(`linear-gradient(to top, ${wash}, transparent)`);
    expect(scrimFade(dark, 'to bottom')).toBe(`linear-gradient(to bottom, ${wash}, transparent)`);
  });
});

describe('overPicture', () => {
  it('is white text on the wash with the theme corner', () => {
    const style = rules(overPicture);
    expect(style.color).toBe('common.white');
    expect(style.borderRadius).toBe(1);
    expect(style.bgcolor(light)).toBe(wash);
    expect(style.bgcolor(dark)).toBe(wash);
  });
});

describe('iconOnPicture', () => {
  it('is white, with a ring that shows keyboard focus on any frame', () => {
    const style = rules(iconOnPicture);
    expect(style.color).toBe('common.white');
    expect(style['&.Mui-focusVisible, &:focus-visible']).toMatchObject({ outlineStyle: 'solid', outlineColor: 'common.white', outlineWidth: 2 });
  });

  it('dims to the design ring strength when disabled', () => {
    const disabled = rules(iconOnPicture)['&.Mui-disabled'];
    expect(disabled.color(light)).toBe(`rgba(255, 255, 255, ${tokens.state.ring})`);
  });
});

describe('menuPaperSx', () => {
  it('is as wide as the theme spacing says, and no taller than most of the screen', () => {
    const style = rules(menuPaperSx);
    expect(style.minWidth(light)).toBe(light.spacing(32));
    expect(style.maxWidth(light)).toBe(light.spacing(40));
    expect(style.maxHeight).toBe('70vh');
  });
});
