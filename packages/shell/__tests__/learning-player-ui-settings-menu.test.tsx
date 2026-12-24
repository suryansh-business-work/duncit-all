/**
 * The gear menu: one page at a time, a way back from each, and a close that
 * returns it to its first page. The player's own state is a small stateful
 * stand-in so the pages really change when the menu asks them to.
 */
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningSettingsMenu from '../src/learning-player/LearningSettingsMenu';
import type { SettingsView } from '../src/learning-player/settings/settingsViews';
import { LearningStageContext } from '../src/learning-player/learningStage';
import { DEFAULT_PICTURE, type PictureSettings } from '../src/learning-player/learningStyle';
import type { LearningPlayerModel } from '../src/learning-player/useLearningPlayer';
import { makeModel, type FakeModel } from './helpers/learningModel';

/** Holds the menu's anchor, page and picture as the player does, and records each ask in the model's spies. */
function Harness({ model, onOuterKey }: Readonly<{ model: FakeModel; onOuterKey?: () => void }>) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [view, setView] = useState<SettingsView>('main');
  const [picture, setPicture] = useState<PictureSettings>(DEFAULT_PICTURE);
  // The one cast: the menu reads a handful of fields of the real model, and this stand-in has exactly those.
  const m = {
    ...model,
    settingsAnchor: anchor,
    setSettingsAnchor: (next: HTMLElement | null) => {
      model.setSettingsAnchor(next);
      setAnchor(next);
    },
    settingsView: view,
    setSettingsView: (next: SettingsView) => {
      model.setSettingsView(next);
      setView(next);
    },
    picture,
    setPicture: (next: PictureSettings) => {
      model.setPicture(next);
      setPicture(next);
    },
  } as unknown as LearningPlayerModel;
  return (
    <div role="presentation" onKeyDown={onOuterKey}>
      <button type="button" onClick={(event) => m.setSettingsAnchor(event.currentTarget)}>
        Open settings
      </button>
      <LearningSettingsMenu m={m} />
    </div>
  );
}

const PAGES: [string, () => HTMLElement][] = [
  ['Speed', () => screen.getByRole('group', { name: 'Speed presets' })],
  ['Quality', () => screen.getByRole('list', { name: 'Quality' })],
  ['Language', () => screen.getByRole('list', { name: 'Language' })],
  ['Subtitles', () => screen.getByRole('list', { name: 'Subtitles' })],
  ['Sound', () => screen.getByRole('button', { name: 'Reset sound' })],
  ['Picture', () => screen.getByRole('slider', { name: 'Brightness' })],
  ['Repeat a section', () => screen.getByRole('list', { name: 'Repeat a section' })],
  ['Sleep timer', () => screen.getByRole('list', { name: 'Sleep timer' })],
];

const mainPage = () => screen.queryByRole('list', { name: 'Settings' });

function setup(over: Parameters<typeof makeModel>[0] = {}) {
  const user = userEvent.setup();
  const made = makeModel(over);
  const outer = vi.fn();
  const view = render(<Harness model={made.model} onOuterKey={outer} />);
  const open = () => user.click(screen.getByRole('button', { name: 'Open settings' }));
  return { ...made, user, outer, open, ...view };
}

describe('LearningSettingsMenu', () => {
  it('draws nothing until the gear opens it, then shows the first page without a back button', async () => {
    const { open } = setup();
    expect(mainPage()).not.toBeInTheDocument();

    await open();
    expect(mainPage()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it.each(PAGES)('"%s" opens its own page, titled and with a way back', async (label, probe) => {
    const { open, user } = setup();
    await open();
    await user.click(screen.getByText(label));

    expect(screen.getByRole('heading', { level: 3, name: label })).toBeInTheDocument();
    expect(probe()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(mainPage()).not.toBeInTheDocument();
  });

  it('goes back to the first page, and stays open, with the back button', async () => {
    const { open, user, model } = setup();
    await open();
    await user.click(screen.getByText('Speed'));
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(mainPage()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(model.setSettingsView).toHaveBeenLastCalledWith('main');
    // Opening it set the anchor to the gear; going back must not have cleared it again.
    expect(model.setSettingsAnchor).not.toHaveBeenCalledWith(null);
  });

  it('carries a change made on the Picture page back to the first page\'s summary', async () => {
    const { open, user, model } = setup();
    await open();
    const row = () => screen.getByText('Picture').closest('.MuiListItemButton-root');
    expect(row()).toHaveTextContent('PictureOff');

    await user.click(screen.getByText('Picture'));
    await user.click(screen.getByRole('button', { name: 'Flip sideways' }));
    expect(model.setPicture).toHaveBeenCalledWith({ ...DEFAULT_PICTURE, flipH: true });
    expect(screen.getByRole('button', { name: 'Flip sideways' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(row()).toHaveTextContent('PictureOn');
  });

  it.each([
    ['Save a picture of this frame', 'snapshot'],
    ['Picture in picture', 'togglePip'],
    ['Keyboard shortcuts', 'toggleHelp'],
  ] as const)('"%s" closes the menu first, then runs %s', async (label, command) => {
    const { open, user, model } = setup();
    await open();
    await user.click(screen.getByText(label));

    expect(model.commands[command]).toHaveBeenCalledTimes(1);
    expect(model.setSettingsAnchor).toHaveBeenCalledWith(null);
    expect(model.setSettingsView).toHaveBeenCalledWith('main');
    const closed = model.setSettingsAnchor.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
    const ran = model.commands[command].mock.invocationCallOrder[0] ?? Number.NEGATIVE_INFINITY;
    expect(closed).toBeLessThan(ran);
    await waitFor(() => expect(mainPage()).not.toBeInTheDocument());
  });

  it('closes on Escape and opens at the first page next time, wherever it was left', async () => {
    const { open, user, model } = setup();
    await open();
    await user.click(screen.getByText('Sound'));
    expect(screen.getByRole('heading', { level: 3, name: 'Sound' })).toBeInTheDocument();

    // The clicked row left the page, so the key goes to something that is still in the menu.
    fireEvent.keyDown(screen.getByRole('heading', { level: 3, name: 'Sound' }), { key: 'Escape' });
    expect(model.setSettingsAnchor).toHaveBeenLastCalledWith(null);
    expect(model.setSettingsView).toHaveBeenLastCalledWith('main');
    await waitFor(() => expect(mainPage()).not.toBeInTheDocument());

    await open();
    expect(mainPage()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('closes when the viewer clicks outside it', async () => {
    const { open, model } = setup();
    await open();
    const backdrop = document.body.querySelector<HTMLElement>('.MuiBackdrop-root');
    if (!backdrop) throw new Error('the open menu has no backdrop');

    fireEvent.click(backdrop);
    expect(model.setSettingsAnchor).toHaveBeenCalledWith(null);
    await waitFor(() => expect(mainPage()).not.toBeInTheDocument());
  });

  it('keeps its keys to itself, so a shortcut typed in the menu does not reach the player', async () => {
    const { open, outer } = setup();
    const gear = screen.getByRole('button', { name: 'Open settings' });
    fireEvent.keyDown(gear, { key: 'k' });
    expect(outer).toHaveBeenCalledTimes(1);

    await open();
    fireEvent.keyDown(screen.getByText('Speed'), { key: 'k' });
    fireEvent.keyDown(screen.getByText('Speed'), { key: 'ArrowRight' });
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it('opens beside the page by default', async () => {
    const { open, container } = setup();
    await open();
    expect(container).not.toContainElement(mainPage());
    expect(document.body).toContainElement(mainPage());
  });

  it('opens inside the player\'s box when there is one, so it is seen in full screen', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    const made = makeModel();
    const user = userEvent.setup();
    render(
      <LearningStageContext.Provider value={stage}>
        <Harness model={made.model} />
      </LearningStageContext.Provider>,
    );
    await user.click(screen.getByRole('button', { name: 'Open settings' }));
    expect(stage).toContainElement(mainPage());
    stage.remove();
  });
});
