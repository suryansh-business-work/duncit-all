/**
 * What frames the picture: the keyboard-shortcuts sheet, the host that floats
 * the video as a mini player without remounting it, and the tab strip under
 * the player.
 */
import { createRef, useEffect, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import LearningMiniPlayerHost from '../src/learning-player/LearningMiniPlayerHost';
import LearningShortcutsDialog from '../src/learning-player/LearningShortcutsDialog';
import LearningWatchTabs, { type LearningWatchTab } from '../src/learning-player/LearningWatchTabs';
import { LEARNING_SHORTCUT_GROUPS } from '../src/learning-player/learningKeys';
import { LearningStageContext } from '../src/learning-player/learningStage';
import { createTheme } from '@mui/material/styles';
import { declaredInMedia, declaredStyle } from './helpers/declaredStyle';

describe('LearningShortcutsDialog', () => {
  const GROUP_TITLES: Record<string, string> = { playback: 'Playback', seeking: 'Moving around', sound: 'Sound', view: 'View' };

  it('draws nothing while closed', () => {
    render(<LearningShortcutsDialog open={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists every group with its keys in <kbd> and what each does', () => {
    render(<LearningShortcutsDialog open onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(LEARNING_SHORTCUT_GROUPS.map((group) => group.id)).toEqual(Object.keys(GROUP_TITLES));

    LEARNING_SHORTCUT_GROUPS.forEach((group) => {
      const section = within(dialog).getByRole('region', { name: GROUP_TITLES[group.id] });
      const keys = Array.from(section.querySelectorAll('kbd')).map((key) => key.textContent);
      expect(keys).toEqual(group.items.flatMap((item) => item.keys));
      expect(section.querySelectorAll('dd')).toHaveLength(group.items.length);
    });

    const playOrPause = within(dialog).getByText('Play or pause');
    expect(Array.from(playOrPause.previousElementSibling?.querySelectorAll('kbd') ?? []).map((key) => key.textContent)).toEqual(['Space', 'K']);
    expect(dialog.textContent).not.toContain('learning.player.');
  });

  it('closes from its Close button', async () => {
    const onClose = vi.fn();
    render(<LearningShortcutsDialog open onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<LearningShortcutsDialog open onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps its keys to itself, so Space does not also pause the video behind it', () => {
    const behind = vi.fn();
    render(
      <div onKeyDown={behind}>
        <button type="button">outside the dialog</button>
        <LearningShortcutsDialog open onClose={vi.fn()} />
      </div>,
    );

    fireEvent.keyDown(screen.getByRole('dialog'), { key: ' ' });
    expect(behind).not.toHaveBeenCalled();

    // The same key from outside the dialog does reach the player (the page behind a modal is hidden from the tree, hence `hidden`).
    fireEvent.keyDown(screen.getByRole('button', { name: 'outside the dialog', hidden: true }), { key: ' ' });
    expect(behind).toHaveBeenCalledTimes(1);
  });

  it('opens inside the stage, so it can be read in full screen', () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    render(
      <LearningStageContext.Provider value={stage}>
        <LearningShortcutsDialog open onClose={vi.fn()} />
      </LearningStageContext.Provider>,
    );
    expect(stage).toContainElement(screen.getByRole('dialog'));
    stage.remove();
  });
});

describe('LearningMiniPlayerHost', () => {
  type HostProps = ComponentProps<typeof LearningMiniPlayerHost>;

  const refs = () => ({ placeRef: createRef<HTMLDivElement>(), frameRef: createRef<HTMLDivElement>() });
  const handlers = () => ({ onToggle: vi.fn(), onClose: vi.fn(), onBack: vi.fn() });
  const hostProps = (over: Partial<HostProps> = {}): Omit<HostProps, 'children'> => ({ ...refs(), ...handlers(), mini: false, playing: false, ...over });

  it('fills its place in the page with the video while it is not floating', () => {
    const props = hostProps();
    render(
      <LearningMiniPlayerHost {...props}>
        <video data-testid="video" />
      </LearningMiniPlayerHost>,
    );
    const frame = props.frameRef.current as HTMLDivElement;
    expect(props.placeRef.current).toContainElement(frame);
    expect(frame).toContainElement(screen.getByTestId('video'));
    expect(frame).toHaveAttribute('data-mini', 'false');
    expect(frame).not.toHaveAttribute('role');
    expect(declaredStyle(frame, 'position')).toBe('absolute');
    expect(screen.queryByTestId('learning-mini-note')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('lets the player be taller in theater mode only', () => {
    const normal = hostProps();
    const { unmount } = render(<LearningMiniPlayerHost {...normal}>content</LearningMiniPlayerHost>);
    expect(declaredStyle(normal.placeRef.current as HTMLElement, 'max-height')).toBe('');
    unmount();

    const theater = hostProps({ theater: true });
    render(<LearningMiniPlayerHost {...theater}>content</LearningMiniPlayerHost>);
    expect(declaredStyle(theater.placeRef.current as HTMLElement, 'max-height')).toBe('80vh');
  });

  it('pins the frame to the corner as a labelled region, and says where the video went', () => {
    const props = hostProps({ mini: true });
    render(<LearningMiniPlayerHost {...props}>content</LearningMiniPlayerHost>);
    const frame = screen.getByRole('region', { name: 'Mini player' });
    expect(frame).toBe(props.frameRef.current);
    expect(frame).toHaveAttribute('data-mini', 'true');
    expect(declaredStyle(frame, 'position')).toBe('fixed');
    expect(screen.getByTestId('learning-mini-note')).toHaveTextContent('Playing in the mini player');
  });

  it('sizes the floating frame by the screen: most of a phone, a fixed width from a tablet up', () => {
    const props = hostProps({ mini: true });
    render(<LearningMiniPlayerHost {...props}>content</LearningMiniPlayerHost>);
    const frame = props.frameRef.current as HTMLDivElement;
    expect(declaredInMedia(frame, 'width', /min-width:\s*0px/)).toBe('60vw');
    expect(declaredInMedia(frame, 'width', /min-width:\s*600px/)).toBe(createTheme().spacing(44));
  });

  it('offers Pause while it plays, and Play while it is paused', () => {
    const { rerender } = render(<LearningMiniPlayerHost {...hostProps({ mini: true, playing: true })}>content</LearningMiniPlayerHost>);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();

    rerender(<LearningMiniPlayerHost {...hostProps({ mini: true, playing: false })}>content</LearningMiniPlayerHost>);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('hands each overlay button to its handler', async () => {
    const props = hostProps({ mini: true, playing: true });
    render(<LearningMiniPlayerHost {...props}>content</LearningMiniPlayerHost>);

    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await userEvent.click(screen.getByRole('button', { name: 'Back to the player' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close the mini player' }));

    expect(props.onToggle).toHaveBeenCalledTimes(1);
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the very same frame, and the video in it, when it starts and stops floating', () => {
    let mounts = 0;
    function Probe() {
      useEffect(() => {
        mounts += 1;
      }, []);
      return <video data-testid="video" />;
    }
    const shared = { ...refs(), ...handlers(), playing: true };
    const { rerender } = render(
      <LearningMiniPlayerHost {...shared} mini={false}>
        <Probe />
      </LearningMiniPlayerHost>,
    );
    const frame = shared.frameRef.current;
    const video = screen.getByTestId('video');

    rerender(
      <LearningMiniPlayerHost {...shared} mini>
        <Probe />
      </LearningMiniPlayerHost>,
    );
    expect(shared.frameRef.current).toBe(frame);
    expect(screen.getByTestId('video')).toBe(video);
    expect(frame).toHaveAttribute('data-mini', 'true');

    rerender(
      <LearningMiniPlayerHost {...shared} mini={false}>
        <Probe />
      </LearningMiniPlayerHost>,
    );
    expect(shared.frameRef.current).toBe(frame);
    expect(screen.getByTestId('video')).toBe(video);
    expect(mounts).toBe(1);
  });
});

describe('LearningWatchTabs', () => {
  const TABS: [LearningWatchTab, ...LearningWatchTab[]] = [
    { key: 'comments', label: 'Comments', content: <p>Comments body</p> },
    { key: 'notes', label: 'Notes', content: <p>Notes body</p> },
  ];

  function Search() {
    return <output data-testid="search">{useLocation().search}</output>;
  }

  const mount = (at = '/watch') =>
    render(
      <MemoryRouter initialEntries={[at]}>
        <LearningWatchTabs tabs={TABS} />
        <Search />
      </MemoryRouter>,
    );

  it('opens the first tab, as a labelled tab list whose panel is named by its tab', () => {
    mount();
    expect(screen.getByRole('tablist', { name: 'More about this video' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Comments' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel', { name: 'Comments' })).toHaveTextContent('Comments body');
    expect(screen.getByTestId('learning-tab-comments')).toBe(screen.getByRole('tab', { name: 'Comments' }));
  });

  it('opens the tab that is clicked and writes it to its own query parameter', async () => {
    mount('/watch?list=basics');
    await userEvent.click(screen.getByRole('tab', { name: 'Notes' }));

    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Notes' })).toHaveTextContent('Notes body');
    expect(screen.queryByText('Comments body')).not.toBeInTheDocument();
    const search = new URLSearchParams(screen.getByTestId('search').textContent ?? '');
    expect(search.get('selectedtab_watch')).toBe('notes');
    expect(search.get('list')).toBe('basics');
  });

  it('opens the tab the address names', () => {
    mount('/watch?selectedtab_watch=notes');
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Notes body')).toBeInTheDocument();
  });

  it('falls back to the first tab for a name it does not have, and leaves another strip\'s parameter alone', () => {
    mount('/watch?selectedtab_watch=ghost&selectedtab=notes');
    expect(screen.getByRole('tab', { name: 'Comments' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Comments body')).toBeInTheDocument();
  });
});

describe('LearningMiniPlayerHost — above the page footer', () => {
  it('floats above whatever height the page footer says it has', () => {
    render(
      <LearningMiniPlayerHost placeRef={createRef<HTMLDivElement>()} frameRef={createRef<HTMLDivElement>()} mini playing={false} onToggle={vi.fn()} onClose={vi.fn()} onBack={vi.fn()}>
        content
      </LearningMiniPlayerHost>,
    );
    const rules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .join('\n');
    expect(rules).toContain('var(--duncit-footer-height, 0px)');
  });
});
