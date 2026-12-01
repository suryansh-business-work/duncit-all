/** What the app and the editor's page say to each other. */

export interface RichTextMention {
  /** The CRM user's id, which the server emails. */
  id: string;
  label: string;
}

export const TABLE_ACTIONS = [
  'insert',
  'addRowBefore',
  'addRowAfter',
  'deleteRow',
  'addColumnBefore',
  'addColumnAfter',
  'deleteColumn',
  'toggleHeaderRow',
  'mergeOrSplit',
  'remove',
] as const;
export type TableAction = (typeof TABLE_ACTIONS)[number];

export type MarkCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'heading'
  | 'bulletList'
  | 'numberedList'
  | 'quote'
  | 'unlink'
  | 'clear'
  | 'undo'
  | 'redo'
  | 'focus';

export type EditorCommand =
  | { type: MarkCommand }
  | { type: 'link'; url: string }
  | { type: 'image'; src: string; alt: string }
  | { type: 'table'; action: TableAction }
  | { type: 'mention'; id: string; label: string }
  | { type: 'setHtml'; html: string };

/** What the caret sits in, for the toolbar's pressed and disabled buttons. */
export interface EditorState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  heading: boolean;
  bulletList: boolean;
  numberedList: boolean;
  quote: boolean;
  table: boolean;
  undo: boolean;
  redo: boolean;
  /** The link's address, '' outside one. */
  link: string;
}

export const EMPTY_EDITOR_STATE: EditorState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  heading: false,
  bulletList: false,
  numberedList: false,
  quote: false,
  table: false,
  undo: false,
  redo: false,
  link: '',
};

export type EditorMessage =
  | { type: 'ready' }
  | { type: 'change'; html: string }
  | { type: 'state'; state: EditorState }
  | { type: 'mention'; query: string | null };

/** What would end a script early, or break a string in it: "<" and the two line separators. */
const SCRIPT_BREAKERS = ['<', String.fromCharCode(0x2028), String.fromCharCode(0x2029)];
const BACKSLASH = String.fromCharCode(92);

/** A character as the escape a script reads it by. */
const escaped = (char: string): string =>
  `${BACKSLASH}u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;

/** JSON that can sit inside a script. */
export const scriptJson = (value: unknown): string =>
  SCRIPT_BREAKERS.reduce(
    (json, char) => json.split(char).join(escaped(char)),
    JSON.stringify(value),
  );

/** The script that runs a command in the page (a page still loading ignores it). */
export const commandScript = (command: EditorCommand): string =>
  `window.duncitEditor&&window.duncitEditor.run(${scriptJson(command)});true;`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The state a message carries; anything missing or of another type keeps its empty value. */
function readState(raw: unknown): EditorState {
  const given = isRecord(raw) ? raw : {};
  const on = (key: keyof EditorState) => given[key] === true;
  return {
    bold: on('bold'),
    italic: on('italic'),
    underline: on('underline'),
    strike: on('strike'),
    heading: on('heading'),
    bulletList: on('bulletList'),
    numberedList: on('numberedList'),
    quote: on('quote'),
    table: on('table'),
    undo: on('undo'),
    redo: on('redo'),
    link: typeof given.link === 'string' ? given.link : '',
  };
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** A message from the page, or null for anything it does not say. */
export function readEditorMessage(raw: string): EditorMessage | null {
  const message = parse(raw);
  if (!isRecord(message)) return null;
  if (message.type === 'ready') return { type: 'ready' };
  if (message.type === 'change' && typeof message.html === 'string')
    return { type: 'change', html: message.html };
  if (message.type === 'state') return { type: 'state', state: readState(message.state) };
  if (message.type === 'mention')
    return { type: 'mention', query: typeof message.query === 'string' ? message.query : null };
  return null;
}
