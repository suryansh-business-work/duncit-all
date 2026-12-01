import { decodeEntities } from './htmlText';
import { parseHtml, type HtmlElement, type HtmlNode } from './htmlTree';
import { imageSource, openableHref } from './sanitizeHtml';

/**
 * A stored rich body as blocks React Native can draw. Nothing in it is run or
 * loaded except a picture with an http(s) address, so a body written anywhere
 * is safe to show.
 */

export interface TextMarks {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  mention?: boolean;
  /** An address the phone may open. */
  href?: string;
}

export interface TextRun extends TextMarks {
  text: string;
}

export interface TableCell {
  header: boolean;
  colSpan: number;
  blocks: RichBlock[];
}

export type RichBlock =
  | { kind: 'paragraph'; runs: TextRun[] }
  | { kind: 'heading'; level: number; runs: TextRun[] }
  | { kind: 'list'; ordered: boolean; start: number; items: RichBlock[][] }
  | { kind: 'quote'; blocks: RichBlock[] }
  | { kind: 'code'; text: string }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'table'; rows: TableCell[][] }
  | { kind: 'rule' };

const MARKS: ReadonlyMap<string, TextMarks> = new Map<string, TextMarks>([
  ['b', { bold: true }],
  ['strong', { bold: true }],
  ['i', { italic: true }],
  ['em', { italic: true }],
  ['u', { underline: true }],
  ['ins', { underline: true }],
  ['s', { strike: true }],
  ['strike', { strike: true }],
  ['del', { strike: true }],
  ['code', { code: true }],
]);

const PARAGRAPH = 'p';
/** Blocks that only hold other content. */
const CONTAINERS = new Set([
  PARAGRAPH,
  'div',
  'section',
  'article',
  'main',
  'header',
  'footer',
  'center',
  'dl',
  'dt',
  'dd',
  'caption',
  'li',
  'tr',
  'td',
  'th',
  'body',
  'html',
]);

const isElement = (node: HtmlNode): node is HtmlElement => typeof node !== 'string';

const elementsNamed = (element: HtmlElement, names: readonly string[]): HtmlElement[] =>
  element.children.filter(isElement).filter((child) => names.includes(child.name));

/** The marks inside this element: the outer ones and its own. */
function marksOf(element: HtmlElement, outer: TextMarks): TextMarks {
  if (element.name === 'a') {
    const href = openableHref(element.attrs.href);
    return href ? { ...outer, href } : outer;
  }
  if (element.attrs['data-type'] === 'mention') return { ...outer, mention: true };
  return { ...outer, ...MARKS.get(element.name) };
}

/** Adds text to a line the way a browser lays it out: runs of white space are one space, none at the start. */
function addText(runs: TextRun[], raw: string, marks: TextMarks): void {
  const text = decodeEntities(raw.replaceAll(/[ \t\r\n\f]+/g, ' '));
  const before = runs.at(-1)?.text ?? ' ';
  const shown = /[ \n]$/.test(before) && text.startsWith(' ') ? text.slice(1) : text;
  if (shown) runs.push({ ...marks, text: shown });
}

/** The text without the spaces and line breaks that end it; a non-breaking space stays. */
function withoutEndSpace(text: string): string {
  let end = text.length;
  while (text[end - 1] === ' ' || text[end - 1] === '\n') end -= 1;
  return text.slice(0, end);
}

/** The line without the space that ends it. */
function trimEnd(runs: readonly TextRun[]): TextRun[] {
  const out = [...runs];
  const last = out.pop();
  if (!last) return out;
  const text = withoutEndSpace(last.text);
  return text ? [...out, { ...last, text }] : trimEnd(out);
}

/** Everything a line holds, block boundaries ignored (a heading's words). */
function inlineRuns(nodes: readonly HtmlNode[], marks: TextMarks, runs: TextRun[]): TextRun[] {
  for (const node of nodes) {
    if (!isElement(node)) addText(runs, node, marks);
    else if (node.name === 'br') runs.push({ text: '\n' });
    else inlineRuns(node.children, marksOf(node, marks), runs);
  }
  return runs;
}

/** The text of a code block, its line breaks kept. */
const rawText = (nodes: readonly HtmlNode[]): string =>
  nodes
    .map((node) => {
      if (!isElement(node)) return decodeEntities(node);
      return node.name === 'br' ? '\n' : rawText(node.children);
    })
    .join('');

const positive = (value: string | undefined): number => {
  const number = Number.parseInt(value ?? '', 10);
  return number > 0 ? number : 1;
};

function listBlock(element: HtmlElement): RichBlock {
  return {
    kind: 'list',
    ordered: element.name === 'ol',
    start: positive(element.attrs.start),
    items: elementsNamed(element, ['li']).map((item) => richTextBlocks(item.children)),
  };
}

const rowsOf = (table: HtmlElement): HtmlElement[] =>
  table.children.filter(isElement).flatMap((child) => {
    if (child.name === 'tr') return [child];
    return ['thead', 'tbody', 'tfoot'].includes(child.name) ? elementsNamed(child, ['tr']) : [];
  });

const blankCell = (): TableCell => ({ header: false, colSpan: 1, blocks: [] });

/** A table's rows; a cell that runs over several rows leaves blank cells under it, so columns stay in line. */
function tableBlock(element: HtmlElement): RichBlock {
  const covered: number[] = [];
  const rows = rowsOf(element).map((row) => {
    const cells: TableCell[] = [];
    let column = 0;
    const fill = () => {
      while ((covered[column] ?? 0) > 0) {
        covered[column] = (covered[column] ?? 0) - 1;
        cells.push(blankCell());
        column += 1;
      }
    };
    for (const cell of elementsNamed(row, ['td', 'th'])) {
      fill();
      const colSpan = positive(cell.attrs.colspan);
      const rowSpan = positive(cell.attrs.rowspan);
      for (let i = 0; i < colSpan; i += 1) covered[column + i] = rowSpan - 1;
      cells.push({ header: cell.name === 'th', colSpan, blocks: richTextBlocks(cell.children) });
      column += colSpan;
    }
    fill();
    return cells;
  });
  return { kind: 'table', rows };
}

/** A block this element is on its own, or null when it is a container or inline. */
function ownBlock(element: HtmlElement): RichBlock | null {
  const { name } = element;
  if (name === 'ul' || name === 'ol') return listBlock(element);
  if (name === 'blockquote') return { kind: 'quote', blocks: richTextBlocks(element.children) };
  if (name === 'pre') return { kind: 'code', text: rawText(element.children) };
  if (name === 'table') return tableBlock(element);
  if (name === 'hr') return { kind: 'rule' };
  const heading = /^h([1-6])$/.exec(name);
  if (!heading) return null;
  const runs = trimEnd(inlineRuns(element.children, {}, []));
  return { kind: 'heading', level: Number(heading[1]), runs };
}

/** Collects blocks in order: lines gather until a block ends them. */
class BlockList {
  readonly blocks: RichBlock[] = [];

  private runs: TextRun[] = [];

  /** Ends the current line. */
  flush(): void {
    const runs = trimEnd(this.runs);
    this.runs = [];
    if (runs.length > 0) this.blocks.push({ kind: 'paragraph', runs });
  }

  add(node: HtmlNode, marks: TextMarks): void {
    if (isElement(node)) this.addElement(node, marks);
    else addText(this.runs, node, marks);
  }

  private addElement(element: HtmlElement, marks: TextMarks): void {
    const block = ownBlock(element);
    if (block) this.push(block);
    else if (element.name === 'br') this.runs.push({ text: '\n' });
    else if (element.name === 'img') this.addImage(element);
    else if (CONTAINERS.has(element.name)) this.addContainer(element, marks);
    else element.children.forEach((child) => this.add(child, marksOf(element, marks)));
  }

  private push(block: RichBlock): void {
    this.flush();
    this.blocks.push(block);
  }

  private addImage(element: HtmlElement): void {
    const src = imageSource(element.attrs.src);
    if (src) this.push({ kind: 'image', src, alt: decodeEntities(element.attrs.alt ?? '') });
  }

  private addContainer(element: HtmlElement, marks: TextMarks): void {
    this.flush();
    const before = this.blocks.length;
    element.children.forEach((child) => this.add(child, marks));
    this.flush();
    // An empty paragraph is a blank line the writer left.
    if (element.name === PARAGRAPH && this.blocks.length === before)
      this.blocks.push({ kind: 'paragraph', runs: [] });
  }
}

function richTextBlocks(nodes: readonly HtmlNode[]): RichBlock[] {
  const list = new BlockList();
  nodes.forEach((node) => list.add(node, {}));
  list.flush();
  return list.blocks;
}

/** A stored body as blocks to draw. */
export const parseRichText = (html: string | null | undefined): RichBlock[] =>
  richTextBlocks(parseHtml(html));
