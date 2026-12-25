/**
 * The player's shortcuts from the rest of the page: which presses reach it,
 * and which stay with the page, a text box or something open over it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, renderHook } from '@testing-library/react';
import { keyBelongsToPage } from '../src/learning-player/learningKeys';
import { useLearningPageKeys } from '../src/learning-player/useLearningPageKeys';
import { downloadFailureKey } from '../src/learning-player/learning';

const added: HTMLElement[] = [];
const onPage = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement = document.body) => {
  const node = document.createElement(tag);
  parent.append(node);
  added.push(node);
  return node;
};

afterEach(() => added.splice(0).forEach((node) => node.remove()));

const mount = (enabled = true) => {
  const frame = onPage('div');
  const onKeyDown = vi.fn();
  const view = renderHook(() => useLearningPageKeys({ frameRef: { current: frame }, enabled, onKeyDown }));
  return { frame, onKeyDown, ...view };
};

describe('useLearningPageKeys', () => {
  it('passes a shortcut pressed elsewhere on the page to the player', () => {
    const { onKeyDown } = mount();
    fireEvent.keyDown(document.body, { key: 'm' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('leaves the frame, text boxes, scroll keys, other keys and handled presses alone', () => {
    const { frame, onKeyDown } = mount();
    fireEvent.keyDown(frame, { key: 'm' });
    fireEvent.keyDown(onPage('input'), { key: 'm' });
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    fireEvent.keyDown(document.body, { key: 'q' });
    const handled = new KeyboardEvent('keydown', { key: 'm', bubbles: true, cancelable: true });
    handled.preventDefault();
    document.body.dispatchEvent(handled);
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  it('listens for nothing when switched off, and stops when it goes away', () => {
    const off = mount(false);
    fireEvent.keyDown(document.body, { key: 'm' });
    expect(off.onKeyDown).not.toHaveBeenCalled();
    off.unmount();

    const on = mount();
    on.unmount();
    fireEvent.keyDown(document.body, { key: 'm' });
    expect(on.onKeyDown).not.toHaveBeenCalled();
  });
});

describe('keyBelongsToPage', () => {
  it('keeps the scroll keys, and every key of something open over the page', () => {
    const modal = onPage('div');
    modal.className = 'MuiModal-root';
    expect(keyBelongsToPage(document.body, 'Home')).toBe(true);
    expect(keyBelongsToPage(onPage('button', modal), 'm')).toBe(true);
    expect(keyBelongsToPage(document.body, 'm')).toBe(false);
    expect(keyBelongsToPage(null, 'm')).toBe(false);
  });
});

describe('downloadFailureKey', () => {
  const refusal = (code: string) => ({ errors: [{ extensions: { code } }] });

  it("turns the server's code into the viewer's words, and falls back for any other failure", () => {
    expect(downloadFailureKey(refusal('DOWNLOADS_OFF'))).toBe('learning.player.download.off');
    expect(downloadFailureKey(refusal('FILE_NOT_DOWNLOADABLE'))).toBe('learning.player.download.notDownloadable');
    expect(downloadFailureKey(refusal('NOT_FOUND'))).toBe('learning.player.download.notPublished');
    expect(downloadFailureKey(new Error('offline'))).toBe('learning.player.download.failed');
    expect(downloadFailureKey(refusal('OTHER'), 'fallback.key')).toBe('fallback.key');
  });
});
