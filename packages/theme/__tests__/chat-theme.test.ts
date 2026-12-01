import { describe, expect, it } from 'vitest';
import { decomposeColor, type Theme } from '@mui/material/styles';
import {
  AA_TEXT,
  CHAT_THEMES,
  DEFAULT_CHAT_THEME,
  chatBubbleColors,
  contrastRatio,
  createDuncitTheme,
  mix,
  tokens,
  type AccentColors,
} from '../src';

/** An accent white text cannot be read on, so the palette has to step it. */
const orange: AccentColors = { light: '#fdba74', main: '#f97316', hover: '#ea580c', active: '#c2410c' };

const MODES = [
  ['light', 'Duncit’s accent', tokens.defaultAccent],
  ['dark', 'Duncit’s accent', tokens.defaultAccent],
  ['light', 'an orange accent', orange],
  ['dark', 'an orange accent', orange],
] as const;

/** What a fill with an alpha looks like once it lies on the card. */
function onCard(fill: string, { palette }: Theme): string {
  const { type, values } = decomposeColor(fill);
  if (type !== 'rgba') return fill;
  const [red, green, blue, alpha = 1] = values;
  const solid = `#${[red, green, blue].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
  return mix(palette.background.paper, solid, alpha);
}

describe('the chat themes', () => {
  it('are seven, and somebody who never picked one gets the soft one', () => {
    expect(CHAT_THEMES).toEqual(['SOFT', 'GREY', 'BLUE', 'GREEN', 'PURPLE', 'AMBER', 'BRAND']);
    expect(DEFAULT_CHAT_THEME).toBe('SOFT');
  });
});

describe.each(MODES)('chatBubbleColors in %s with %s', (mode, _name, accent) => {
  const theme = createDuncitTheme(mode, accent);
  const { palette } = theme;
  const wash = mode === 'dark' ? tokens.state.tint.dark : tokens.state.tint.light;

  it.each([
    ['SOFT', palette.primary.main],
    ['BLUE', palette.info.main],
    ['GREEN', palette.success.main],
    ['PURPLE', palette.secondary.main],
    ['AMBER', palette.warning.main],
  ] as const)('%s is its palette colour washed into the card, under the page’s own ink', (chatTheme, main) => {
    const { bgcolor, color } = chatBubbleColors(theme, chatTheme);
    expect(bgcolor).toBe(mix(palette.background.paper, main, wash));
    expect(bgcolor).not.toBe(palette.background.paper);
    expect(color).toBe(palette.text.primary);
    expect(contrastRatio(color, bgcolor)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('GREY is the palette’s selected tint, readable once it lies on the card', () => {
    const { bgcolor, color } = chatBubbleColors(theme, 'GREY');
    expect(bgcolor).toBe(palette.action.selected);
    expect(color).toBe(palette.text.primary);
    const seen = onCard(bgcolor, theme);
    expect(seen).not.toBe(palette.background.paper);
    expect(contrastRatio(color, seen)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('BRAND is the accent under whatever can be read on it', () => {
    const { bgcolor, color } = chatBubbleColors(theme, 'BRAND');
    expect(bgcolor).toBe(palette.primary.main);
    expect(color).toBe(palette.primary.contrastText);
    expect(contrastRatio(color, bgcolor)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('gives no two themes the same fill', () => {
    const fills = CHAT_THEMES.map((chatTheme) => onCard(chatBubbleColors(theme, chatTheme).bgcolor, theme));
    expect(new Set(fills).size).toBe(CHAT_THEMES.length);
  });
});

describe('a theme in the other mode', () => {
  it.each(CHAT_THEMES.map((chatTheme) => [chatTheme]))('%s is another fill in dark than in light', (chatTheme) => {
    const light = chatBubbleColors(createDuncitTheme('light'), chatTheme);
    const dark = chatBubbleColors(createDuncitTheme('dark'), chatTheme);
    expect(dark.bgcolor).not.toBe(light.bgcolor);
  });
});
