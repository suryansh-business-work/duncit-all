/** What the Learning shell adds to the console chrome: the playlist crumb and the room a floating video takes. */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createTheme } from '@mui/material/styles';
import { AppBreadcrumbs, BreadcrumbProvider } from '@duncit/shell';
import MiniPlayerClearance, { miniPlayerClearanceStyles } from '../../../src/layout/MiniPlayerClearance';
import PlaylistCrumbs from '../../../src/layout/PlaylistCrumbs';
import { UploadDefaultsProvider, useRegisterUploadDefaults } from '../../../src/layout/uploadDefaults';
import { MemoryRouter } from 'react-router';

function Page({ playlist }: Readonly<{ playlist?: string }>) {
  useRegisterUploadDefaults('crm', playlist);
  return null;
}

const mount = (playlist?: string) =>
  render(
    <MemoryRouter initialEntries={['/p/crm/list/mcp-connectors']}>
      <UploadDefaultsProvider>
        <BreadcrumbProvider>
          <AppBreadcrumbs nav={[]} appName="Learning" />
          <PlaylistCrumbs />
          <Page playlist={playlist} />
        </BreadcrumbProvider>
      </UploadDefaultsProvider>
    </MemoryRouter>,
  );

describe('PlaylistCrumbs', () => {
  it('says Playlist, never the address spelled out, until the page has its playlist', () => {
    mount();

    const trail = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(trail.textContent).toContain('Playlist');
    expect(trail.textContent).not.toMatch(/Mcp|Crm/);
  });

  it('names the playlist once the page has it', () => {
    mount('MCP connectors');

    expect(screen.getByRole('navigation', { name: 'breadcrumb' }).textContent).toContain('MCP connectors');
  });
});

describe('MiniPlayerClearance', () => {
  it('reserves the floating video’s height and lifts toasts above it, only while it floats', () => {
    const theme = createTheme();
    const styles = miniPlayerClearanceStyles(theme) as unknown as Record<string, Record<string, unknown>>;
    const mini = 'body:has([data-mini="true"])';

    expect(styles[mini]['--duncit-floating-reserve']).toBe('calc(33.75vw + 32px)');
    expect(styles[theme.breakpoints.up('sm')]).toEqual({ [mini]: { '--duncit-floating-reserve': 'calc(352px * 9 / 16 + 32px)' } });
    expect(styles[`${mini} .MuiSnackbar-anchorOriginBottomCenter`].marginBottom).toBe(
      'calc(var(--duncit-footer-height, 0px) + var(--duncit-floating-reserve, 0px))',
    );
  });

  it('puts those rules on the page', () => {
    render(<MiniPlayerClearance />);

    const css = Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');
    expect(css).toContain('--duncit-floating-reserve');
  });
});
