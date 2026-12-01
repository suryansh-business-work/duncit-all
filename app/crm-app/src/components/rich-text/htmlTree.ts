import { tokenizeHtml, VOID_TAGS } from './htmlTokens';

export interface HtmlElement {
  name: string;
  attrs: Readonly<Record<string, string>>;
  children: HtmlNode[];
}

/** An element, or text as written (entities still encoded). */
export type HtmlNode = string | HtmlElement;

/** What a tag closes when it opens right inside one of these, as a browser does. */
const ENDS: ReadonlyMap<string, readonly string[]> = new Map([
  ['p', ['p']],
  ['li', ['li']],
  ['tr', ['tr', 'td', 'th']],
  ['td', ['td', 'th']],
  ['th', ['td', 'th']],
]);

/** The HTML as a tree. Unclosed and stray tags are read the way a browser would. */
export function parseHtml(html: string | null | undefined): HtmlNode[] {
  const root: HtmlElement = { name: '', attrs: {}, children: [] };
  const stack: HtmlElement[] = [root];
  const top = (): HtmlElement => stack[stack.length - 1] ?? root;

  const open = (name: string, attrs: Readonly<Record<string, string>>) => {
    const ends = ENDS.get(name) ?? [];
    while (ends.includes(top().name)) stack.pop();
    const element: HtmlElement = { name, attrs, children: [] };
    top().children.push(element);
    if (!VOID_TAGS.has(name)) stack.push(element);
  };
  const close = (name: string) => {
    const depth = stack.map((element) => element.name).lastIndexOf(name);
    if (depth > 0) stack.length = depth;
  };

  for (const token of tokenizeHtml(html ?? '')) {
    if (token.type === 'text') top().children.push(token.text);
    else if (token.type === 'open') open(token.name, Object.fromEntries(token.attrs));
    else close(token.name);
  }
  return root.children;
}
