import { JSDOM } from 'jsdom';

import { buildEditorPage, editorCall, readEditorMessage } from '../editorPage';

const COLORS = {
  color: '#111',
  muted: '#777',
  surface: '#fff',
  accent: '#c00',
  borderColor: '#ddd',
};
const pageOf = (html: string, over = {}) =>
  buildEditorPage({
    html,
    label: 'Terms',
    placeholder: 'Start writing…',
    minHeight: 140,
    colors: COLORS,
    ...over,
  });

/** Loads the page as the WebView does, with the browser's edit commands recorded. */
function openPage(html: string) {
  const sent: Record<string, unknown>[] = [];
  const execCommand = jest.fn();
  const dom = new JSDOM(pageOf(html), {
    runScripts: 'dangerously',
    beforeParse(window) {
      Object.assign(window, {
        ReactNativeWebView: { postMessage: (data: string) => sent.push(JSON.parse(data)) },
      });
      Object.assign(window.document, {
        execCommand,
        queryCommandState: (name: string) => name === 'bold',
        queryCommandEnabled: (name: string) => name === 'undo',
      });
    },
  });
  const { window } = dom;
  const box = window.document.getElementById('editor') as HTMLElement;
  const call = (...args: Parameters<typeof editorCall>) => window.eval(editorCall(...args));
  const cursorIn = (selector: string) => {
    const range = window.document.createRange();
    range.selectNodeContents(box.querySelector(selector) as Element);
    range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    window.document.dispatchEvent(new window.Event('selectionchange'));
  };
  const last = (type: string) => sent.filter((message) => message.type === type).pop();
  return { window, box, call, cursorIn, last, execCommand };
}

describe('buildEditorPage', () => {
  it('opens on the stored text without reporting a change', () => {
    const { box, last } = openPage('<p>Return <b>clean</b></p>');
    expect(box.innerHTML).toBe('<p>Return <b>clean</b></p>');
    expect(box.dataset.empty).toBe('false');
    expect(last('change')).toBeUndefined();
    expect(last('height')).toEqual({ type: 'height', height: 0 });
  });

  it('keeps text that looks like markup from ending the page’s own script', () => {
    const text = '<p>a</p><!-- </script><script>window.hacked = 1</script> -->';
    const { box, window } = openPage(text);
    expect(box.innerHTML).toBe(text);
    expect('hacked' in window).toBe(false);
  });

  it('lets no inline handler run and escapes the label and placeholder', () => {
    const page = pageOf('', { label: 'A "b" & <c>', placeholder: '"x"' });
    expect(page).toContain("default-src 'none'; img-src https: data:; script-src 'nonce-");
    expect(page).not.toContain('unsafe-inline');
    expect(page).toContain('aria-label="A &quot;b&quot; &amp; &lt;c>"');
    expect(page).toContain('data-placeholder="&quot;x&quot;"');
  });

  it('reports what was typed, and nothing at all once the text is gone', () => {
    const { window, box, last } = openPage('<p>a</p>');
    box.innerHTML = '<p>ab</p>';
    box.dispatchEvent(new window.Event('input'));
    expect(last('change')).toEqual({ type: 'change', html: '<p>ab</p>' });

    box.innerHTML = '<p><br></p>';
    box.dispatchEvent(new window.Event('input'));
    expect(last('change')).toEqual({ type: 'change', html: '' });
    expect(box.dataset.empty).toBe('true');
  });

  it('keeps a text that is only a picture', () => {
    const { window, box, last } = openPage('');
    box.innerHTML = '<p><img src="https://x/a.jpg"></p>';
    box.dispatchEvent(new window.Event('input'));
    expect(last('change')?.html).toContain('<img');
  });

  it('says which formats and link the cursor is in', () => {
    const { cursorIn, last } = openPage('<h2><a href="https://x.in">Hi</a></h2>');
    cursorIn('a');
    expect(last('state')).toMatchObject({
      active: { bold: true, italic: false, heading: true, quote: false },
      link: 'https://x.in',
      canUndo: true,
      canRedo: false,
    });
  });

  it.each([
    ['bold', ['bold', undefined]],
    ['strike', ['strikeThrough', undefined]],
    ['bulletList', ['insertUnorderedList', undefined]],
    ['heading', ['formatBlock', '<h2>']],
    ['quote', ['formatBlock', '<blockquote>']],
    ['undo', ['undo', undefined]],
  ])('runs %s on the text', (command, [name, value]) => {
    const { call, execCommand } = openPage('<p>a</p>');
    call('run', command as string);
    expect(execCommand).toHaveBeenLastCalledWith(name, false, value);
  });

  describe('turning a list on', () => {
    /** What Chrome does: the line becomes a list inside its own paragraph, the caret at its start. */
    function openLine(line: string, caret: number) {
      const page = openPage(`<p>Return</p><p>${line}</p>`);
      const { window, box, execCommand } = page;
      const place = (node: Node, offset: number) => {
        const range = window.document.createRange();
        range.setStart(node, offset);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        window.document.dispatchEvent(new window.Event('selectionchange'));
      };
      execCommand.mockImplementation((name: string) => {
        if (name !== 'insertUnorderedList') return;
        (box.lastElementChild as Element).innerHTML = `<ul><li>${line}</li></ul>`;
        const item = box.querySelector('li') as Element;
        place(item.firstChild ?? item, 0);
      });
      const paragraph = box.lastElementChild as Element;
      place(paragraph.firstChild ?? paragraph, caret);
      page.call('run', 'bulletList');
      const range = window.getSelection()?.getRangeAt(0) as Range;
      return { ...page, at: [range.startContainer.nodeName, range.startOffset], range };
    }

    it('leaves the cursor where it was in the line', () => {
      const { at, range } = openLine('One', 2);
      expect(range.startContainer.textContent).toBe('One');
      expect(at).toEqual(['#text', 2]);
    });

    it('stays on an empty line instead of going back to the one above', () => {
      expect(openLine('', 0).at).toEqual(['LI', 0]);
    });

    it('saves the list on its own, not inside a paragraph', () => {
      const { last } = openLine('One', 3);
      expect(last('change')?.html).toBe('<p>Return</p><ul><li>One</li></ul>');
    });
  });

  it('turns a heading and a quote off again', () => {
    const { call, cursorIn, execCommand } = openPage('<h2>a</h2><blockquote>b</blockquote>');
    cursorIn('h2');
    call('run', 'heading');
    expect(execCommand).toHaveBeenLastCalledWith('formatBlock', false, '<p>');
    cursorIn('blockquote');
    call('run', 'quote');
    expect(execCommand).toHaveBeenLastCalledWith('outdent', false, undefined);
  });

  it('links the words under the cursor’s link, or writes the address where there are none', () => {
    const { call, cursorIn, execCommand } = openPage('<p>a</p><p><a href="https://x.in">b</a></p>');
    cursorIn('p');
    call('link', 'https://y.in/?a=1&b=2');
    expect(execCommand).toHaveBeenLastCalledWith(
      'insertHTML',
      false,
      '<a href="https://y.in/?a=1&amp;b=2">https://y.in/?a=1&amp;b=2</a>',
    );
    cursorIn('a');
    call('link', 'https://z.in');
    expect(execCommand).toHaveBeenLastCalledWith('createLink', false, 'https://z.in');
    call('run', 'removeLink');
    expect(execCommand).toHaveBeenLastCalledWith('unlink', false, undefined);
  });

  it('puts an uploaded picture in, and replaces the text from outside', () => {
    const { box, call, execCommand, last } = openPage('<p>a</p>');
    call('image', 'https://x/a.jpg');
    expect(execCommand).toHaveBeenLastCalledWith(
      'insertHTML',
      false,
      '<img src="https://x/a.jpg" alt="">',
    );
    const before = last('change');
    call('setHtml', '<p>new</p>');
    expect(box.innerHTML).toBe('<p>new</p>');
    expect(last('change')).toBe(before);
  });

  it('pastes as plain text', () => {
    const { window, box, execCommand } = openPage('');
    const paste = Object.assign(new window.Event('paste', { cancelable: true }), {
      clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'plain' : '<b>x</b>') },
    });
    box.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(execCommand).toHaveBeenLastCalledWith('insertText', false, 'plain');
  });
});

describe('readEditorMessage', () => {
  it('reads the page’s messages and drops anything else', () => {
    expect(readEditorMessage('{"type":"change","html":"<p>a</p>"}')).toEqual({
      type: 'change',
      html: '<p>a</p>',
    });
    expect(readEditorMessage('{"type":"other"}')).toBeNull();
    expect(readEditorMessage('null')).toBeNull();
    expect(readEditorMessage('not json')).toBeNull();
  });
});
