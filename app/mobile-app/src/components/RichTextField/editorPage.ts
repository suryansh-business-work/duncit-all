import { EDITOR_SCRIPT } from './editorScript';

export type RichTextCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'heading'
  | 'bulletList'
  | 'numberedList'
  | 'quote'
  | 'removeLink'
  | 'clearFormatting'
  | 'undo'
  | 'redo';

export interface EditorState {
  /** Which formats the cursor is inside, by command name. */
  active: Partial<Record<RichTextCommand, boolean>>;
  /** The link under the cursor, or ''. */
  link: string;
  canUndo: boolean;
  canRedo: boolean;
}

export type EditorMessage =
  | { type: 'change'; html: string }
  | { type: 'height'; height: number }
  | ({ type: 'state' } & EditorState);

export const IDLE_STATE: EditorState = { active: {}, link: '', canUndo: false, canRedo: false };

interface PageOptions {
  html: string;
  label: string;
  placeholder: string;
  minHeight: number;
  colors: { color: string; muted: string; surface: string; accent: string; borderColor: string };
}

/**
 * Names the page's own script and style to its content policy. It is no secret:
 * markup set through innerHTML never runs a <script>, and the policy is what
 * stops the inline handlers (`onerror=…`) that otherwise would.
 */
const NONCE = 'duncit-editor';

/** JSON safe inside a <script> block: a `</script>` in the text cannot end it. */
const scriptJson = (value: string) => JSON.stringify(value).replaceAll('<', String.raw`\u003c`);

const attribute = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** The editor's page, painted in the app's own theme. */
export function buildEditorPage({ html, label, placeholder, minHeight, colors }: PageOptions) {
  const policy = [
    "default-src 'none'",
    'img-src https: data:',
    `script-src 'nonce-${NONCE}'`,
    `style-src 'nonce-${NONCE}'`,
  ].join('; ');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${NONCE}">
html, body { margin: 0; background: ${colors.surface}; }
#editor { box-sizing: border-box; min-height: ${minHeight}px; padding: 12px 16px; outline: none; color: ${colors.color}; caret-color: ${colors.accent}; font: 15px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
#editor[data-empty="true"]::before { content: attr(data-placeholder); position: absolute; color: ${colors.muted}; pointer-events: none; }
#editor p { margin: 0 0 8px; }
#editor h1, #editor h2, #editor h3 { margin: 0 0 8px; font-size: 19px; line-height: 1.3; }
#editor ul, #editor ol { margin: 0 0 8px; padding-left: 24px; }
#editor blockquote { margin: 0 0 8px; padding-left: 12px; border-left: 3px solid ${colors.borderColor}; }
#editor a { color: ${colors.accent}; }
#editor img { max-width: 100%; height: auto; }
#editor td, #editor th { border: 1px solid ${colors.borderColor}; padding: 4px; }
</style></head><body>
<div id="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${attribute(label)}" data-placeholder="${attribute(placeholder)}"></div>
<script id="initial" type="application/json" nonce="${NONCE}">${scriptJson(html)}</script>
<script nonce="${NONCE}">${EDITOR_SCRIPT}</script>
</body></html>`;
}

/** The JavaScript that calls one of the page's functions with one text. */
export const editorCall = (name: 'run' | 'link' | 'image' | 'setHtml', value: string) =>
  `window.duncitEditor.${name}(${JSON.stringify(value)});` + ' true;';

/** A message from the page; null for anything that is not one of ours. */
export function readEditorMessage(data: string): EditorMessage | null {
  try {
    const message = JSON.parse(data) as EditorMessage | null;
    return message && ['change', 'height', 'state'].includes(message.type) ? message : null;
  } catch {
    return null;
  }
}
