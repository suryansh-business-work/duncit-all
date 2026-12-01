import { runInNewContext } from 'vm';

import {
  commandScript,
  EMPTY_EDITOR_STATE,
  readEditorMessage,
  scriptJson,
} from '../editorProtocol';

/** What the app and the editor's page say to each other, and what is not listened to. */

describe('scriptJson', () => {
  it('writes JSON a script reads back as it was, with nothing in it that could end the script', () => {
    const value = { html: '</script><p>a</p>', breaks: `${String.fromCharCode(0x2028, 0x2029)}"` };
    const json = scriptJson(value);
    expect(json).not.toContain('<');
    expect(json).not.toContain(String.fromCharCode(0x2028));
    expect(json).not.toContain(String.fromCharCode(0x2029));
    expect(JSON.parse(json)).toEqual(value);
  });
});

describe('commandScript', () => {
  it('runs the command when the page is ready, and nothing before', () => {
    const script = commandScript({ type: 'link', url: "https://x.co/'a'" });
    const run = jest.fn();
    runInNewContext(script, { window: { duncitEditor: { run } } });
    expect(run).toHaveBeenCalledWith({ type: 'link', url: "https://x.co/'a'" });
    expect(runInNewContext(script, { window: {} })).toBe(true);
  });
});

describe('readEditorMessage', () => {
  const read = (message: unknown) => readEditorMessage(JSON.stringify(message));

  it('reads what the page says', () => {
    expect(read({ type: 'ready' })).toEqual({ type: 'ready' });
    expect(read({ type: 'change', html: '<p>a</p>' })).toEqual({
      type: 'change',
      html: '<p>a</p>',
    });
    expect(read({ type: 'mention', query: 'As' })).toEqual({ type: 'mention', query: 'As' });
    expect(read({ type: 'mention', query: null })).toEqual({ type: 'mention', query: null });
    expect(read({ type: 'state', state: { bold: true, link: 'https://x' } })).toEqual({
      type: 'state',
      state: { ...EMPTY_EDITOR_STATE, bold: true, link: 'https://x' },
    });
  });

  it('takes nothing of the wrong shape for a state', () => {
    expect(read({ type: 'state', state: { bold: 'yes', link: 4, extra: true } })).toEqual({
      type: 'state',
      state: EMPTY_EDITOR_STATE,
    });
    expect(read({ type: 'state' })).toEqual({ type: 'state', state: EMPTY_EDITOR_STATE });
  });

  it('does not listen to anything else', () => {
    expect(readEditorMessage('not json')).toBeNull();
    expect(read('ready')).toBeNull();
    expect(read(null)).toBeNull();
    expect(read({ type: 'change' })).toBeNull();
    expect(read({ type: 'other' })).toBeNull();
  });
});
