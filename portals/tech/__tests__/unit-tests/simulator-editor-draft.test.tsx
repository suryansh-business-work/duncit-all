import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { ApolloProvider } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { addMarker, addText } from '../../src/pages/app-web-simulator/editor/studio/edits';
import { lengthsOf, mediaOf, readTimeline, videoProps } from '../../src/pages/app-web-simulator/editor/studio/draft/project';
import { SAVE_DELAY_MS, useTimelineDraft } from '../../src/pages/app-web-simulator/editor/studio/draft/useTimelineDraft';
import type { Timeline } from '../../src/pages/app-web-simulator/composition/timeline';
import type { VideoProject } from '../../src/pages/app-web-simulator/editor/queries';
import { fakeServer, refuse, type Answer } from '../mocks/simulator.mock';
import { projectOf, text, timelineOf } from '../mocks/simulator-editor.mock';

const spies = vi.hoisted(() => ({ notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifyError: spies.notifyError }));

const SAVE = 'TechSimulatorSaveTimeline';

/** Saves what it is sent and counts the revision up, as the server does. */
const saver = (): Answer => {
  let revision = 3;
  return ({ input }) => {
    revision += 1;
    return { saveSimulatorTimeline: { __typename: 'SimulatorProject', id: 'p1', revision, timeline_json: input.timeline_json } };
  };
};

function open(answer: Answer = saver()) {
  const server = fakeServer({ [SAVE]: answer });
  const wrapper = ({ children }: { children: ReactNode }) => <ApolloProvider client={server.client}>{children}</ApolloProvider>;
  const hook = renderHook(() => useTimelineDraft(projectOf(), timelineOf()), { wrapper });
  const draft = () => hook.result.current;
  return {
    server,
    draft,
    unmount: hook.unmount,
    edit: (label: string, key?: string) => act(() => draft().apply((timeline) => addMarker(timeline, 1000, label)?.timeline ?? timeline, key)),
    labels: () => draft().timeline.markers.map((marker) => marker.label),
    saves: () => server.calls(SAVE).map(({ input }) => ({ revision: input.revision, markers: (JSON.parse(input.timeline_json) as Timeline).markers.length })),
  };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  spies.notifyError.mockReset();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('an edit', () => {
  it('is on screen at once and saved a moment after the last one, against the revision it was made on', async () => {
    const { draft, edit, saves, labels } = open();
    edit('a');
    expect(labels()).toEqual(['a']);
    expect(draft().saveState).toBe('pending');
    await pass(SAVE_DELAY_MS - 100);
    edit('b');
    await pass(SAVE_DELAY_MS - 100);
    expect(saves()).toEqual([]);
    await pass(200);
    expect(saves()).toEqual([{ revision: 3, markers: 2 }]);
    expect(draft()).toMatchObject({ saveState: 'saved', unsaved: false });
    edit('c');
    await pass(SAVE_DELAY_MS);
    expect(saves()[1]).toEqual({ revision: 4, markers: 3 });
  });

  it('that changes nothing is not saved', async () => {
    const { draft, saves } = open();
    act(() => draft().apply((timeline) => timeline));
    await pass(SAVE_DELAY_MS);
    expect(saves()).toEqual([]);
    expect(draft()).toMatchObject({ saveState: 'saved', canUndo: false });
  });

  it('can be undone and redone, and each is saved', async () => {
    const { draft, edit, labels, saves } = open();
    act(() => draft().undo());
    act(() => draft().redo());
    expect(draft().saveState).toBe('saved');
    edit('a');
    edit('b');
    act(() => draft().undo());
    expect(labels()).toEqual(['a']);
    expect(draft()).toMatchObject({ canUndo: true, canRedo: true });
    act(() => draft().redo());
    expect(labels()).toEqual(['a', 'b']);
    expect(draft().canRedo).toBe(false);
    act(() => draft().undo());
    edit('c');
    expect(draft().canRedo).toBe(false);
    await pass(SAVE_DELAY_MS);
    expect(saves()).toEqual([{ revision: 3, markers: 2 }]);
  });

  it('typed letter by letter is undone as one', () => {
    const { draft, edit, labels } = open();
    edit('a', 'text:t1');
    edit('b', 'text:t1');
    edit('c', 'text:t2');
    act(() => draft().undo());
    expect(labels()).toEqual(['a', 'b']);
    act(() => draft().undo());
    expect(labels()).toEqual([]);
  });

  it('made while a save is on its way is saved after it, against the new revision', async () => {
    const server = open();
    server.edit('a');
    await act(async () => {
      const first = server.draft().flush();
      await Promise.resolve();
      await Promise.resolve();
      server.draft().apply((timeline) => addMarker(timeline, 2000, 'b')?.timeline ?? timeline);
      await first;
    });
    expect(server.draft().saveState).toBe('pending');
    await pass(SAVE_DELAY_MS);
    expect(server.saves()).toEqual([{ revision: 3, markers: 1 }, { revision: 4, markers: 2 }]);
    expect(server.draft().saveState).toBe('saved');
  });

  it('takes the server’s cleaned timeline when it differs', async () => {
    const { draft, edit, labels } = open(() => ({ saveSimulatorTimeline: { __typename: 'SimulatorProject', id: 'p1', revision: 4, timeline_json: JSON.stringify(timelineOf({ markers: [{ at_ms: 1000, label: 'cleaned' }] })) } }));
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(labels()).toEqual(['cleaned']);
    expect(draft().saveState).toBe('saved');
  });

  it('keeps what is on screen when the server’s answer cannot be read', async () => {
    const { edit, labels } = open(() => ({ saveSimulatorTimeline: { __typename: 'SimulatorProject', id: 'p1', revision: 4, timeline_json: '{' } }));
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(labels()).toEqual(['a']);
  });
});

describe('a save that fails', () => {
  it('says why, keeps the edit and can be tried again', async () => {
    const { draft, edit, server, saves } = open(refuse('The server is busy.', 'SERVICE_UNAVAILABLE'));
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(draft()).toMatchObject({ saveState: 'failed', unsaved: true });
    expect(spies.notifyError).toHaveBeenCalledWith('The server is busy.');
    server.answers[SAVE] = saver();
    await act(async () => {
      expect(await draft().flush()).toBe(true);
    });
    expect(draft().saveState).toBe('saved');
    expect(saves()).toHaveLength(2);
  });

  it('is a failure too when the server answers nothing', async () => {
    const { draft, edit } = open(() => ({ saveSimulatorTimeline: null as never }));
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(draft().saveState).toBe('failed');
  });

  it('because somebody else saved first stops saving until it is reloaded', async () => {
    const { draft, edit, saves, unmount } = open(refuse('This video was changed somewhere else.', 'STALE_REVISION'));
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(draft().saveState).toBe('stale');
    expect(spies.notifyError).not.toHaveBeenCalled();
    edit('b');
    await pass(SAVE_DELAY_MS * 2);
    expect(saves()).toHaveLength(1);
    await act(async () => {
      expect(await draft().flush()).toBe(false);
    });
    unmount();
    await pass(SAVE_DELAY_MS);
    expect(saves()).toHaveLength(1);
  });
});

describe('a change made by the server', () => {
  const changed = (over: Partial<VideoProject> = {}) => projectOf(timelineOf({ markers: [{ at_ms: 0, label: 'server' }] }), { revision: 9, recordings: [], ...over });

  it('saves what is waiting first, then puts the server’s timeline on screen as one step that can be undone', async () => {
    const { draft, edit, labels, saves } = open();
    edit('mine');
    let answer: VideoProject | null = null;
    await act(async () => {
      answer = await draft().fromServer(async () => changed(), true);
    });
    expect(answer).not.toBeNull();
    expect(saves()).toEqual([{ revision: 3, markers: 1 }]);
    expect(labels()).toEqual(['server']);
    expect(draft().media.recordings).toEqual([]);
    expect(draft().saveState).toBe('saved');
    act(() => draft().undo());
    expect(labels()).toEqual(['mine']);
    await pass(SAVE_DELAY_MS);
    expect(saves()[1]).toEqual({ revision: 9, markers: 1 });
  });

  it('that only adds media leaves the timeline alone', async () => {
    const { draft, labels } = open();
    await act(async () => {
      await draft().fromServer(async () => changed());
    });
    expect(labels()).toEqual([]);
    expect(draft().media.recordings).toEqual([]);
  });

  it('is not asked for when the edit before it could not be saved', async () => {
    const { draft, edit } = open(refuse('No.', 'FORBIDDEN'));
    edit('a');
    const work = vi.fn(async () => changed());
    await act(async () => {
      expect(await draft().fromServer(work, true)).toBeNull();
    });
    expect(work).not.toHaveBeenCalled();
  });

  it('answers nothing when the server did, and a refusal does not stop later saves', async () => {
    const { draft, edit, saves } = open();
    await act(async () => {
      expect(await draft().fromServer(async () => undefined)).toBeNull();
      await expect(
        draft().fromServer(async () => {
          throw new Error('refused');
        }),
      ).rejects.toThrow('refused');
    });
    edit('a');
    await pass(SAVE_DELAY_MS);
    expect(saves()).toHaveLength(1);
  });
});

it('saves what is waiting when the editor is left', async () => {
  const { edit, unmount, saves } = open();
  edit('a');
  unmount();
  await pass(0);
  expect(saves()).toEqual([{ revision: 3, markers: 1 }]);
});

describe('a project', () => {
  it('reads a timeline, and says when it cannot', () => {
    expect(readTimeline(JSON.stringify(timelineOf()))).toEqual(timelineOf());
    expect(readTimeline('{')).toBeNull();
  });

  it('knows how long its recordings and sounds are', () => {
    const lengths = lengthsOf(mediaOf(projectOf()));
    expect(lengths.recordings.get('r1')).toBe(8000);
    expect(lengths.assets.get('voice')).toBe(5000);
  });

  it('gives the player exactly what a render is given', () => {
    const props = videoProps(timelineOf({ texts: [text()] }), mediaOf(projectOf()));
    expect(Object.keys(props.recordings[0])).toEqual(['id', 'url', 'width', 'height', 'interactions']);
    expect(Object.keys(props.assets[0])).toEqual(['id', 'kind', 'url']);
    expect(props.timeline).toEqual(addText(timelineOf(), 1000, 'Open the app') ? timelineOf({ texts: [text()] }) : null);
  });
});
