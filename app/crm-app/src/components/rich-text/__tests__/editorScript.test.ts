/**
 * @jest-environment node
 */
import { JSDOM } from 'jsdom';

import { editorDocument } from '../editorDocument';
import {
  commandScript,
  readEditorMessage,
  type EditorCommand,
  type EditorMessage,
  type EditorState,
  type TableAction,
} from '../editorProtocol';

/** The editor's page, run in a real DOM: what each command does to the text and what the page tells the app. */

const COLORS = {
  background: '#fff',
  ink: '#111',
  muted: '#666',
  border: '#ddd',
  soft: '#eee',
  accent: '#c00',
  accentSoft: '#fdd',
};

function openEditor(html = '') {
  const messages: EditorMessage[] = [];
  const exec = jest.fn();
  const dom = new JSDOM(
    editorDocument({
      html,
      label: 'Message "x"',
      placeholder: 'Start <here>',
      colors: COLORS,
      nonce: 'n1',
    }),
    {
      runScripts: 'dangerously',
      beforeParse(window) {
        Object.assign(window, {
          ReactNativeWebView: {
            postMessage: (raw: string) => {
              const message = readEditorMessage(raw);
              if (!message) throw new Error(`not understood: ${raw}`);
              messages.push(message);
            },
          },
        });
        Object.assign(window.document, { execCommand: exec });
      },
    },
  );
  const { document } = dom.window;
  const editor = document.querySelector('#editor');
  if (!editor) throw new Error('no editor');
  const last = <T extends EditorMessage['type']>(type: T) =>
    messages.filter((m): m is Extract<EditorMessage, { type: T }> => m.type === type).at(-1);
  const find = (selector: string, at = 0): Element => {
    const node = editor.querySelectorAll(selector)[at];
    if (!node) throw new Error(`no ${selector}`);
    return node;
  };
  const textOf = (node: Element): Node => {
    let at: Node = node;
    while (at.firstChild) at = at.firstChild;
    return at;
  };
  const select = (from: Node, start: number, to: Node = from, end: number = start) => {
    const range = document.createRange();
    range.setStart(from, start);
    range.setEnd(to, end);
    const selection = dom.window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new dom.window.Event('selectionchange'));
  };
  return {
    dom,
    editor,
    exec,
    messages,
    find,
    run: (command: EditorCommand) => {
      dom.window.eval(commandScript(command));
    },
    table: (action: TableAction) => {
      dom.window.eval(commandScript({ type: 'table', action }));
    },
    /** Puts the caret in an element's text (its start unless told otherwise). */
    caret: (selector: string, at = 0, offset = 0) => select(textOf(find(selector, at)), offset),
    select,
    textOf,
    /** Types at the caret the way a keyboard does: the text changes, then the page hears of it. */
    type: (node: Node, text: string) => {
      node.textContent = text;
      select(node, text.length);
      editor.dispatchEvent(new dom.window.Event('input'));
    },
    html: () => last('change')?.html,
    state: (): EditorState => {
      const message = last('state');
      if (!message) throw new Error('no state');
      return message.state;
    },
    mention: () => last('mention'),
    rows: () =>
      Array.from(editor.querySelectorAll('tr')).map((row) =>
        Array.from(row.children).map(
          (cell) =>
            `${cell.nodeName.toLowerCase()}:${cell.textContent ?? ''}:${cell.getAttribute('colspan') ?? 1}x${cell.getAttribute('rowspan') ?? 1}`,
        ),
      ),
  };
}

const TABLE =
  '<table><colgroup><col><col></colgroup><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr>' +
  '<tr><td><p>1</p></td><td><p>2</p></td></tr></tbody></table>';

afterEach(() => jest.restoreAllMocks());

describe('opening the page', () => {
  it('shows the body, says it is ready, and lets nothing but its own script run', () => {
    const page = openEditor('<p>Hi <b>there</b></p>');
    expect(page.editor.innerHTML).toBe('<p>Hi <b>there</b></p>');
    expect(page.messages.map((m) => m.type)).toEqual(['state', 'ready']);
    expect(page.editor.getAttribute('aria-label')).toBe('Message "x"');
    expect(page.editor.getAttribute('data-placeholder')).toBe('Start <here>');
    const policy = page.dom.window.document
      .querySelector('meta[http-equiv]')
      ?.getAttribute('content');
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'nonce-n1'");
    expect(page.state()).toMatchObject({ undo: false, redo: false, table: false, link: '' });
  });

  it('opens an empty body as a blank line with the placeholder', () => {
    const page = openEditor();
    expect(page.editor.innerHTML).toBe('<p><br></p>');
    expect(page.editor.getAttribute('data-empty')).toBe('true');
    page.run({ type: 'setHtml', html: '<p>x</p>' });
    expect(page.editor.hasAttribute('data-empty')).toBe(false);
  });

  it('cannot be ended early by the body it opens with', () => {
    const page = openEditor('<p>&lt;/script&gt;</p></script><p>still here</p>');
    expect(page.messages.some((m) => m.type === 'ready')).toBe(true);
    expect(page.editor.textContent).toContain('still here');
  });
});

describe('typing', () => {
  it('sends every edit, without the marks the page adds for itself', () => {
    const mention =
      '<span data-type="mention" class="rich-text-mention" data-id="u1" data-label="Asha">@Asha</span>';
    const page = openEditor(`<p>Hi</p><p>${mention}</p>`);
    expect(page.find('span').getAttribute('contenteditable')).toBe('false');
    page.type(page.textOf(page.find('p')), 'Hi all');
    expect(page.html()).toBe(`<p>Hi all</p><p>${mention}</p>`);
  });

  it('answers an emptied text with an empty body', () => {
    const page = openEditor('<p>Hi</p>');
    page.editor.innerHTML = '';
    page.editor.dispatchEvent(new page.dom.window.Event('input'));
    expect(page.html()).toBe('');
    expect(page.editor.innerHTML).toBe('<p><br></p>');
  });

  it('gives loose words a paragraph and moves a list out of one', () => {
    const page = openEditor('loose <b>words</b><p>a<ul><li>x</li></ul></p>');
    expect(page.editor.innerHTML).toContain('<p>loose <b>words</b></p>');
    page.find('p', 1).appendChild(page.find('ul'));
    page.editor.dispatchEvent(new page.dom.window.Event('input'));
    expect(page.html()).toContain('<p>a</p><ul><li>x</li></ul>');
  });

  it('undoes typing in one step and an action in another, and redoes both', () => {
    const page = openEditor('<p>a</p>');
    page.type(page.textOf(page.find('p')), 'ab');
    page.type(page.textOf(page.find('p')), 'abc');
    page.run({ type: 'heading' });
    expect(page.html()).toBe('<h2>abc</h2>');
    expect(page.state()).toMatchObject({ undo: true, redo: false, heading: true });
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>abc</p>');
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>a</p>');
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>a</p>');
    expect(page.state()).toMatchObject({ undo: false, redo: true });
    page.run({ type: 'redo' });
    page.run({ type: 'redo' });
    page.run({ type: 'redo' });
    expect(page.html()).toBe('<h2>abc</h2>');
    expect(page.state().redo).toBe(false);
  });

  it('starts a new step after a pause, and forgets what was undone once something else is typed', () => {
    const page = openEditor('<p>a</p>');
    const clock = page.dom.window.Date;
    const start = clock.now();
    page.type(page.textOf(page.find('p')), 'ab');
    clock.now = () => start + 5000;
    page.type(page.textOf(page.find('p')), 'abc');
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>ab</p>');
    page.type(page.textOf(page.find('p')), 'abd');
    expect(page.state().redo).toBe(false);
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>ab</p>');
  });

  it('takes a body from the app as one step to undo, without sending it back', () => {
    const page = openEditor('<p>mine</p>');
    const before = page.messages.filter((m) => m.type === 'change').length;
    page.run({ type: 'setHtml', html: '<p>improved</p>' });
    expect(page.editor.innerHTML).toBe('<p>improved</p>');
    expect(page.messages.filter((m) => m.type === 'change')).toHaveLength(before);
    page.run({ type: 'undo' });
    expect(page.html()).toBe('<p>mine</p>');
  });
});

describe('formatting', () => {
  it('asks the browser for the marks and lists', () => {
    const page = openEditor('<p>a</p>');
    (
      [
        ['bold', 'bold'],
        ['italic', 'italic'],
        ['underline', 'underline'],
        ['strike', 'strikeThrough'],
        ['bulletList', 'insertUnorderedList'],
        ['numberedList', 'insertOrderedList'],
      ] as const
    ).forEach(([type, command]) => {
      page.run({ type });
      expect(page.exec).toHaveBeenLastCalledWith(command, false, null);
    });
  });

  it('turns every line in the selection into a heading and back', () => {
    const page = openEditor('<p>a</p><p>b</p><p>c</p>');
    page.select(page.textOf(page.find('p')), 0, page.textOf(page.find('p', 1)), 1);
    page.run({ type: 'heading' });
    expect(page.html()).toBe('<h2>a</h2><h2>b</h2><p>c</p>');
    page.run({ type: 'heading' });
    expect(page.html()).toBe('<p>a</p><p>b</p><p>c</p>');
  });

  it('keeps the caret when a blank line becomes a heading', () => {
    const page = openEditor();
    page.run({ type: 'heading' });
    expect(page.editor.innerHTML).toBe('<h2><br></h2>');
    expect(page.state().heading).toBe(true);
  });

  it('quotes the lines in the selection and takes the quote off again', () => {
    const page = openEditor('<p>a</p><ul><li>b</li></ul><p>c</p>');
    page.select(page.textOf(page.find('p')), 0, page.textOf(page.find('li')), 1);
    page.run({ type: 'quote' });
    expect(page.html()).toBe('<blockquote><p>a</p><ul><li>b</li></ul></blockquote><p>c</p>');
    expect(page.state()).toMatchObject({ quote: true });
    page.run({ type: 'quote' });
    expect(page.html()).toBe('<p>a</p><ul><li>b</li></ul><p>c</p>');
  });

  it('says which list the caret is in', () => {
    const page = openEditor('<ul><li>a</li></ul><ol><li>b</li></ol>');
    page.caret('ul li');
    expect(page.state()).toMatchObject({ bulletList: true, numberedList: false });
    page.caret('ol li');
    expect(page.state()).toMatchObject({ bulletList: false, numberedList: true });
  });

  it('clears formatting: headings, quotes and lists become paragraphs with every word kept', () => {
    const page = openEditor(
      '<h2>H</h2><blockquote><p>Q</p></blockquote><ul><li>a<ul><li><p>b</p></li></ul></li><li>c <b>d</b></li></ul>',
    );
    page.select(page.textOf(page.find('h2')), 0, page.textOf(page.find('li', 2)), 1);
    page.run({ type: 'clear' });
    expect(page.exec).toHaveBeenLastCalledWith('removeFormat', false, null);
    expect(page.html()).toBe('<p>H</p><p>Q</p><p>a</p><p>b</p><p>c <b>d</b></p>');
  });
});

describe('links', () => {
  it('writes the address as the words when nothing is selected', () => {
    const page = openEditor('<p>see </p>');
    page.caret('p', 0, 4);
    page.run({ type: 'link', url: 'https://duncit.com' });
    expect(page.html()).toBe(
      '<p>see <a href="https://duncit.com" target="_blank" rel="noreferrer">https://duncit.com</a></p>',
    );
  });

  it('links a selection through the browser, changes the link under the caret, and removes it', () => {
    const page = openEditor('<p>see <a href="https://a.co">this</a> now</p>');
    const text = page.textOf(page.find('p'));
    page.select(text, 0, text, 3);
    page.run({ type: 'link', url: 'https://b.co' });
    expect(page.exec).toHaveBeenLastCalledWith('createLink', false, 'https://b.co');
    page.caret('a', 0, 2);
    expect(page.state().link).toBe('https://a.co');
    page.run({ type: 'link', url: 'https://c.co' });
    expect(page.find('a').getAttribute('href')).toBe('https://c.co');
    page.run({ type: 'unlink' });
    expect(page.html()).toBe('<p>see this now</p>');
    expect(page.state().link).toBe('');
    page.run({ type: 'unlink' });
    expect(page.html()).toBe('<p>see this now</p>');
  });
});

describe('pictures', () => {
  it('goes in under the line being written, with a line to carry on', () => {
    const page = openEditor('<p>a</p>');
    page.caret('p', 0, 1);
    page.run({ type: 'image', src: 'https://x/a.png', alt: 'Turf' });
    expect(page.html()).toBe('<p>a</p><img src="https://x/a.png" alt="Turf"><p><br></p>');
  });

  it('takes the place of a blank line, and stays inside the table cell it was put in', () => {
    const page = openEditor();
    page.run({ type: 'image', src: 'https://x/a.png', alt: '' });
    expect(page.html()).toBe('<img src="https://x/a.png"><p><br></p>');
    const table = openEditor(TABLE);
    table.caret('td');
    table.run({ type: 'image', src: 'https://x/b.png', alt: '' });
    expect(table.find('td').querySelector('img')).not.toBeNull();
    expect(table.rows()).toHaveLength(2);
  });
});

describe('mentions', () => {
  const pick: EditorCommand = { type: 'mention', id: 'u"1', label: 'Asha <Rao>' };

  it('asks for people while a name is typed after "@", and stops when it is not a name', () => {
    const page = openEditor('<p>x</p>');
    const text = page.textOf(page.find('p'));
    page.type(text, 'Call @');
    expect(page.mention()?.query).toBe('');
    page.type(text, 'Call @As');
    expect(page.mention()?.query).toBe('As');
    page.type(text, 'mail asha@duncit');
    expect(page.mention()?.query).toBeNull();
    page.type(text, `@${'a'.repeat(41)}`);
    expect(page.mention()?.query).toBeNull();
  });

  it('puts the person in place of what was typed, as the token the server reads', () => {
    const page = openEditor('<p>x</p>');
    page.type(page.textOf(page.find('p')), 'Call @As');
    page.run(pick);
    expect(page.html()).toBe(
      '<p>Call <span data-type="mention" class="rich-text-mention" data-id="u&quot;1" data-label="Asha <Rao>">@Asha &lt;Rao&gt;</span>&nbsp;</p>',
    );
    expect(page.find('span').getAttribute('contenteditable')).toBe('false');
    expect(page.mention()?.query).toBeNull();
  });

  it('goes in at the caret when nothing was typed', () => {
    const page = openEditor('<p>Hi</p>');
    page.caret('p', 0, 2);
    page.run(pick);
    expect(page.editor.textContent).toContain('Hi@Asha <Rao>');
  });
});

describe('tables', () => {
  it('inserts three by three with a header row, in place of a blank line', () => {
    const page = openEditor();
    page.table('insert');
    expect(page.rows()).toEqual([
      ['th::1x1', 'th::1x1', 'th::1x1'],
      ['td::1x1', 'td::1x1', 'td::1x1'],
      ['td::1x1', 'td::1x1', 'td::1x1'],
    ]);
    expect(page.state().table).toBe(true);
    expect(page.editor.lastElementChild?.nodeName).toBe('P');
  });

  it('adds and deletes rows and columns around the caret', () => {
    const page = openEditor(TABLE);
    page.caret('td');
    page.table('addRowBefore');
    expect(page.rows().map((r) => r.join())).toEqual([
      'th:A:1x1,th:B:1x1',
      'td::1x1,td::1x1',
      'td:1:1x1,td:2:1x1',
    ]);
    page.caret('tr:last-child td');
    page.table('addRowAfter');
    expect(page.rows()).toHaveLength(4);
    page.table('deleteRow');
    expect(page.rows()).toHaveLength(3);
    page.caret('th');
    page.table('addColumnBefore');
    expect(page.rows()[0]).toEqual(['th::1x1', 'th:A:1x1', 'th:B:1x1']);
    page.caret('th', 2);
    page.table('addColumnAfter');
    expect(page.rows()[2]).toEqual(['td::1x1', 'td:1:1x1', 'td:2:1x1', 'td::1x1']);
    expect(page.editor.querySelectorAll('col')).toHaveLength(4);
    page.caret('th', 0);
    page.table('deleteColumn');
    expect(page.rows()[0]).toEqual(['th:A:1x1', 'th:B:1x1', 'th::1x1']);
    expect(page.editor.querySelectorAll('col')).toHaveLength(3);
  });

  it('turns the header row on and off', () => {
    const page = openEditor(TABLE);
    page.caret('td');
    page.table('toggleHeaderRow');
    expect(page.rows()[0]).toEqual(['td:A:1x1', 'td:B:1x1']);
    page.table('toggleHeaderRow');
    expect(page.rows()[0]).toEqual(['th:A:1x1', 'th:B:1x1']);
  });

  it('merges the selected cells with their words, and splits them again', () => {
    const page = openEditor(TABLE);
    page.select(page.textOf(page.find('th')), 0, page.textOf(page.find('td', 1)), 1);
    page.table('mergeOrSplit');
    expect(page.rows()).toEqual([['th:AB12:2x2'], []]);
    page.caret('th');
    page.table('mergeOrSplit');
    expect(page.rows()).toEqual([
      ['th:AB12:1x1', 'th::1x1'],
      ['th::1x1', 'th::1x1'],
    ]);
  });

  it('leaves cells alone when one of them reaches out of the selection', () => {
    const page = openEditor(
      '<table><tbody><tr><td rowspan="2"><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td></tr><tr><td><p>d</p></td><td><p>e</p></td></tr></tbody></table>',
    );
    page.select(page.textOf(page.find('td', 2)), 0, page.textOf(page.find('td', 3)), 1);
    const before = page.rows();
    page.table('mergeOrSplit');
    expect(page.rows()).toEqual(before);
  });

  it('keeps cells that span rows and columns whole as rows and columns come and go', () => {
    const page = openEditor(
      '<table><tbody><tr><td rowspan="2"><p>a</p></td><td colspan="2"><p>b</p></td></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table>',
    );
    page.caret('td', 1);
    page.table('addRowAfter');
    expect(page.rows()).toEqual([
      ['td:a:1x3', 'td:b:2x1'],
      ['td::1x1', 'td::1x1'],
      ['td:c:1x1', 'td:d:1x1'],
    ]);
    page.caret('tr:last-child td');
    page.table('addColumnAfter');
    expect(page.rows()).toEqual([
      ['td:a:1x3', 'td:b:3x1'],
      ['td::1x1', 'td::1x1', 'td::1x1'],
      ['td:c:1x1', 'td::1x1', 'td:d:1x1'],
    ]);
    page.caret('tr:last-child td');
    page.table('deleteColumn');
    expect(page.rows()[0]).toEqual(['td:a:1x3', 'td:b:2x1']);
    page.caret('td');
    page.table('deleteRow');
    expect(page.rows()).toEqual([
      ['td:a:1x2', 'td::1x1', 'td::1x1'],
      ['td::1x1', 'td:d:1x1'],
    ]);
  });

  it('removes the table with its last row, its last column or when asked, and leaves a line', () => {
    const one = '<table><tbody><tr><td><p>a</p></td></tr></tbody></table>';
    (['deleteRow', 'deleteColumn', 'remove'] as const).forEach((action) => {
      const page = openEditor(one);
      page.caret('td');
      page.table(action);
      expect(page.editor.innerHTML).toBe('<p><br></p>');
      expect(page.html()).toBe('');
    });
  });

  it('does nothing outside a table', () => {
    const page = openEditor(`<p>x</p>${TABLE}`);
    page.caret('p');
    const before = page.rows();
    page.table('deleteRow');
    page.table('remove');
    expect(page.rows()).toEqual(before);
  });
});

describe('pasting', () => {
  const paste = (page: ReturnType<typeof openEditor>, data: Record<string, string>) => {
    const event = new page.dom.window.Event('paste', { cancelable: true });
    Object.assign(event, { clipboardData: { getData: (type: string) => data[type] ?? '' } });
    page.editor.dispatchEvent(event);
    return event;
  };

  it('keeps the structure of pasted text without its styling or code', () => {
    const page = openEditor('<p>a</p>');
    const event = paste(page, {
      'text/html':
        '<style>p{}</style><p style="color:red" class="x" onclick="a()">Hi <a href="https://x.co" id="y">x</a></p><script>1</script>',
    });
    expect(event.defaultPrevented).toBe(true);
    expect(page.exec).toHaveBeenLastCalledWith(
      'insertHTML',
      false,
      '<p>Hi <a href="https://x.co">x</a></p>',
    );
  });

  it('pastes plain text as text', () => {
    const page = openEditor('<p>a</p>');
    paste(page, { 'text/plain': '<b>not bold</b>' });
    expect(page.exec).toHaveBeenLastCalledWith('insertText', false, '<b>not bold</b>');
  });
});
