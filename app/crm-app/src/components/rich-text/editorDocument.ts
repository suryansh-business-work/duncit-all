import { MOBILE, RADII } from '@/constants/design';
import { scriptJson } from './editorProtocol';
import { editorScript } from './editorScript';
import { escapeHtml } from './htmlText';

/** The theme's colours the page is painted with. */
export interface EditorColors {
  background: string;
  ink: string;
  muted: string;
  border: string;
  soft: string;
  accent: string;
  accentSoft: string;
}

export interface EditorDocumentOptions {
  /** The body to open with, already cleaned. */
  html: string;
  label: string;
  placeholder: string;
  colors: EditorColors;
  /** Marks the page's own script as the only one allowed to run. */
  nonce: string;
}

/** 16 px: the size under which a phone zooms the page when the editor takes focus. */
const FONT_SIZE = 16;

const stylesheet = (c: EditorColors): string => `
  html, body { margin: 0; padding: 0; height: 100%; background: ${c.background}; color: ${c.ink}; }
  body { font: ${FONT_SIZE}px/1.6 -apple-system, Roboto, 'Helvetica Neue', sans-serif; }
  #editor { box-sizing: border-box; min-height: 100%; padding: ${MOBILE.gutter}px; outline: none; overflow-wrap: anywhere; caret-color: ${c.accent}; -webkit-user-select: text; user-select: text; }
  #editor[data-empty]::before { content: attr(data-placeholder); color: ${c.muted}; float: left; height: 0; pointer-events: none; }
  p { margin: 0 0 8px; }
  h1, h2, h3, h4, h5, h6 { margin: 12px 0 8px; font-size: 1.25em; font-weight: 500; line-height: 1.3; }
  ul, ol { margin: 0 0 8px; padding-left: 24px; }
  blockquote { margin: 0 0 8px; padding-left: 10px; border-left: 3px solid ${c.border}; color: ${c.muted}; }
  a { color: ${c.accent}; text-decoration: underline; }
  pre, code { font-family: monospace; background: ${c.soft}; border-radius: ${RADII.sm}px; }
  img { display: block; max-width: 100%; height: auto; margin: 8px 0; border-radius: ${RADII.sm}px; }
  table { border-collapse: collapse; width: 100%; table-layout: fixed; margin: 0 0 8px; }
  th, td { border: 1px solid ${c.border}; padding: 6px 8px; vertical-align: top; text-align: left; font-weight: 400; }
  th { background: ${c.soft}; font-weight: 500; }
  th p, td p { margin: 0; }
  .rich-text-mention { background: ${c.accentSoft}; color: ${c.accent}; border-radius: ${RADII.sm}px; padding: 0 2px; font-weight: 500; }
`;

/**
 * The editor's page. Its policy lets only its own script run and only
 * pictures load: no request leaves it, and a body that slipped a handler past
 * the cleaning still could not run it.
 */
export function editorDocument({
  html,
  label,
  placeholder,
  colors,
  nonce,
}: Readonly<EditorDocumentOptions>): string {
  const policy = `default-src 'none'; img-src http: https:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'`;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${stylesheet(colors)}</style>
</head>
<body>
<div id="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${escapeHtml(label)}" data-placeholder="${escapeHtml(placeholder)}"></div>
<script nonce="${nonce}">${editorScript(scriptJson(html))}</script>
</body>
</html>`;
}
