/**
 * The blocks under the watched video: the chapters that open and close, and the
 * phone's strip that names the next video and opens the playlist.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import LearningChapters from '../src/learning-player/LearningChapters';
import LearningNextStrip from '../src/learning-player/LearningNextStrip';

const CHAPTERS = [
  { start_sec: 0, title: 'Open the studio' },
  { start_sec: 30, title: 'Set the hours' },
];

afterEach(() => vi.unstubAllGlobals());

describe('LearningChapters', () => {
  const heading = () => screen.getByRole('button', { name: 'Chapters' });
  const onSeek = vi.fn();
  const mount = () =>
    render(
      <ThemeProvider theme={createTheme()}>
        <LearningChapters label="Chapters" chapters={CHAPTERS} position={31} onSeek={onSeek} />
      </ThemeProvider>,
    );

  it('starts open on a wide screen and closes from its heading', async () => {
    mount();
    expect(heading()).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(heading());

    expect(heading()).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Chapters' })).not.toBeInTheDocument());
  });

  it('starts closed on a phone and opens from its heading', () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    mount();
    expect(screen.queryByRole('list', { name: 'Chapters' })).not.toBeInTheDocument();

    fireEvent.click(heading());

    expect(screen.getByRole('list', { name: 'Chapters' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Set the hours/ }));
    expect(onSeek).toHaveBeenCalledWith(30);
  });
});

describe('LearningNextStrip', () => {
  function Address() {
    const [params] = useSearchParams();
    return <output>{params.toString()}</output>;
  }

  it('puts the playlist tab in the address, keeping the rest, and brings the tabs into view', () => {
    const target = document.createElement('div');
    const scrollIntoView = vi.fn();
    Object.assign(target, { scrollIntoView });
    render(
      <MemoryRouter initialEntries={['/watch/a?t=30']}>
        <LearningNextStrip next={{ title: 'Video b' }} targetRef={{ current: target }} />
        <Address />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Next video: Video b/ }));

    expect(screen.getByRole('status')).toHaveTextContent('t=30&selectedtab_watch=playlist');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
  });

  it('still changes the tab when the tabs are not on the page yet', () => {
    render(
      <MemoryRouter>
        <LearningNextStrip targetRef={{ current: null }} />
        <Address />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open the playlist' }));

    expect(screen.getByRole('status')).toHaveTextContent('selectedtab_watch=playlist');
  });
});
