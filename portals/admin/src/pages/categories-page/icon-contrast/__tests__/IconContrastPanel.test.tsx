import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { logs } from '@duncit/logs';
import IconContrastPanel from '../IconContrastPanel';
import { ICON_CONTRAST_BRANDING } from '../../queries';
import { readIconColor } from '../readIconColor';

vi.mock('../readIconColor', () => ({ readIconColor: vi.fn() }));
const read = vi.mocked(readIconColor);

const LIGHT = 'https://cdn/light.png';
const DARK = 'https://cdn/dark.png';

/** Branding that offers only Violet, with Server tile colours (white light tile, black dark tile and selected fill). */
const brandingMock = (lightSurface = '#ffffff'): MockedResponse => ({
  request: { query: ICON_CONTRAST_BRANDING },
  result: {
    data: {
      branding: {
        __typename: 'Branding',
        theme_token_source: 'SERVER',
        theme_tokens_light: { __typename: 'ThemeTokens', surface: lightSurface, primary: '#000000' },
        theme_tokens_dark: { __typename: 'ThemeTokens', surface: '#000000', primary: '#000000' },
        enabled_color_themes: ['violet'],
      },
    },
  },
});

/** Each image URL reads as the colour given. */
const colours = (byUrl: Record<string, string | null | Error>) =>
  read.mockImplementation(async (url) => {
    const value = byUrl[url];
    if (value instanceof Error) throw value;
    return value ?? null;
  });

const row = (state: 'light' | 'dark' | 'selected') => within(screen.getByTestId(`icon-contrast-${state}`));
const renderPanel = (light: string, dark: string, mock = brandingMock()) =>
  render(<IconContrastPanel light={light} dark={dark} />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={[mock]}>{children}</MockedProvider>
    ),
  });

describe('IconContrastPanel', () => {
  beforeEach(() => read.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it('stays hidden until there is an image to measure', () => {
    renderPanel('SportsSoccer', '');
    expect(screen.queryByTestId('icon-contrast')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('passes a dark icon in light mode and a light icon in dark mode and on the selected tile', async () => {
    colours({ [LIGHT]: '#111111', [DARK]: '#eeeeee' });
    renderPanel(LIGHT, DARK);
    expect(screen.getByRole('group', { name: 'Colour contrast' })).toBeTruthy();
    expect(await row('light').findByText(/^18\.\d\d:1 \(lowest: Violet\)$/)).toBeTruthy();
    expect(await row('dark').findByText(/^1[78]\.\d\d:1 \(lowest: Violet\)$/)).toBeTruthy();
    expect(await row('selected').findByText(/^1[78]\.\d\d:1 \(lowest: Violet\)$/)).toBeTruthy();
    expect(read).toHaveBeenCalledWith(LIGHT);
    expect(read).toHaveBeenCalledWith(DARK);
  });

  it('fails the dark and selected tiles when the light image is shown there too', async () => {
    colours({ [LIGHT]: '#111111' });
    renderPanel(LIGHT, '');
    await waitFor(() => expect(row('dark').getByText(/:1 on Violet: needs 3:1$/)).toBeTruthy());
    expect(row('selected').getByText(/:1 on Violet: needs 3:1$/)).toBeTruthy();
    expect(row('light').getByText(/\(lowest: Violet\)$/)).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('says an icon name is drawn in the theme colour while the dark image is measured', async () => {
    colours({ [DARK]: '#eeeeee' });
    renderPanel('SportsSoccer', DARK);
    expect(row('light').getByText('Drawn in the theme’s own colour, which always meets contrast')).toBeTruthy();
    expect(await row('dark').findByText(/\(lowest: Violet\)$/)).toBeTruthy();
  });

  it('shows the check running until the image is read', async () => {
    read.mockReturnValue(new Promise(() => undefined));
    renderPanel(LIGHT, '');
    expect(row('light').getByText('Checking…')).toBeTruthy();
  });

  it('says so, and logs, when an image cannot be read', async () => {
    const error = vi.spyOn(logs.portal.admin, 'error').mockImplementation(() => undefined);
    colours({ [LIGHT]: new Error('tainted') });
    renderPanel(LIGHT, '');
    expect(await row('light').findByText('Could not read this image to check it')).toBeTruthy();
    expect(error).toHaveBeenCalledWith('categories', 'useIconColor', expect.objectContaining({ url: LIGHT }));
  });

  it('says so when an image has nothing visible in the tile', async () => {
    colours({ [LIGHT]: null });
    renderPanel(LIGHT, '');
    expect(await row('light').findByText('This image has nothing visible in the tile')).toBeTruthy();
  });

  it('waits for Branding, then measures the bundled themes and logs when Branding fails', async () => {
    const error = vi.spyOn(logs.portal.admin, 'error').mockImplementation(() => undefined);
    colours({ [LIGHT]: '#111111' });
    renderPanel(LIGHT, '', { request: { query: ICON_CONTRAST_BRANDING }, error: new Error('network down') });
    expect(row('light').getByText('Checking…')).toBeTruthy();
    // The bundled Indigo primary (#3140c4) is the hardest fill for a near-black icon.
    expect(await row('selected').findByText(/^2\.\d\d:1 on Indigo: needs 3:1$/)).toBeTruthy();
    expect(error).toHaveBeenCalledWith('categories', 'IconContrastPanel', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('says so when the tile colour cannot be measured', async () => {
    colours({ [LIGHT]: '#111111' });
    renderPanel(LIGHT, '', brandingMock('rgba(255,255,255,1)'));
    expect(await row('light').findByText('The tile colour cannot be measured')).toBeTruthy();
  });

  it('ignores an image that finishes reading after the field changed', async () => {
    const OTHER = 'https://cdn/other.png';
    let finishFirst: (color: string) => void = () => undefined;
    read.mockImplementation((url) =>
      url === LIGHT ? new Promise((resolve) => (finishFirst = resolve)) : Promise.resolve('#111111'),
    );
    const view = renderPanel(LIGHT, '');
    view.rerender(<IconContrastPanel light={OTHER} dark="" />);
    expect(await row('light').findByText(/^18\.\d\d:1 \(lowest: Violet\)$/)).toBeTruthy();
    finishFirst('#ffffff');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(row('light').getByText(/^18\.\d\d:1 \(lowest: Violet\)$/)).toBeTruthy();
  });
});
