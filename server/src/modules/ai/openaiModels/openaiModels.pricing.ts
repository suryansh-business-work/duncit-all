import { NO_RATES, hasRate, type OpenAiModelRates } from './openaiModels.types';

/**
 * Reads OpenAI's own pricing page. OpenAI has no pricing API; the page is
 * published as Markdown tables, which is what this parses.
 *
 * Only the standard rate is kept. The page lists it first in every section, so
 * the first table that prices a model wins and the Batch, Flex and Fast tables
 * after it are ignored. The same models sold through cloud platforms, further
 * down, are not what our key is billed at, so reading stops there.
 */

const STOP_AT = new Set(['Tools', 'Cloud platforms']);
const OTHER_TIER = /^#+\s*(?:batch|flex|fast|ultrafast|priority)\b/i;
const HEADING = /^#+\s/;
const SEPARATOR_CELL = /^:?-+:?$/;
/** The page calls this model by its product name. */
const ALIASES: Readonly<Record<string, string>> = { whisper: 'whisper-1' };

/** A page that prices fewer models than this was not read properly. */
export const MIN_PRICED_MODELS = 5;

const cellsOf = (line: string): string[] =>
  line
    .slice(1, line.endsWith('|') ? -1 : undefined)
    .split('|')
    .map((cell) => cell.trim());

/** The text of a cell without the `<a …></a>` anchors the page puts in some of them. */
function plain(cell: string): string {
  let out = '';
  let rest = cell;
  for (let open = rest.indexOf('<a '); open >= 0; open = rest.indexOf('<a ')) {
    const close = rest.indexOf('</a>', open);
    out += rest.slice(0, open);
    rest = close >= 0 ? rest.slice(close + 4) : '';
  }
  return (out + rest).trim();
}

function modelOf(cell: string): string {
  const text = plain(cell);
  if (text.includes('(long context)')) return '';
  const cut = text.indexOf(' (');
  const name = (cut >= 0 ? text.slice(0, cut) : text).trim();
  return ALIASES[name.toLowerCase()] ?? name;
}

/** "$2.50" → 2.5, "Free" → 0, "-" → null. */
function money(cell: string | undefined): number | null {
  const text = (cell ?? '').trim();
  if (text.toLowerCase() === 'free') return 0;
  if (!text.startsWith('$')) return null;
  const value = Number.parseFloat(text.slice(1).replaceAll(',', ''));
  return Number.isFinite(value) ? value : null;
}

interface Columns {
  model: number;
  input: number;
  output: number;
  cached: number;
  modality: number;
  estimate: number;
}

function columnsOf(header: string[]): Columns | null {
  const names = header.map((cell) => cell.toLowerCase().replace('short context ', ''));
  const model = names.indexOf('model');
  if (model < 0) return null;
  return {
    model,
    input: names.indexOf('input'),
    output: names.indexOf('output'),
    cached: names.indexOf('cached input'),
    modality: names.indexOf('modality'),
    estimate: names.indexOf('estimated cost'),
  };
}

function ratesOf(cells: string[], at: Columns): OpenAiModelRates {
  const input = cells[at.input] ?? '';
  const perChars = input.includes('characters');
  const estimate = cells[at.estimate] ?? '';
  return {
    input_per_1m: perChars ? null : money(input),
    output_per_1m: money(cells[at.output]),
    cached_input_per_1m: money(cells[at.cached]),
    per_minute: estimate.includes('minute') ? money(estimate) : null,
    per_1m_chars: perChars ? money(input) : null,
  };
}

const merge = (into: OpenAiModelRates, from: OpenAiModelRates): OpenAiModelRates => ({
  input_per_1m: into.input_per_1m ?? from.input_per_1m,
  output_per_1m: into.output_per_1m ?? from.output_per_1m,
  cached_input_per_1m: into.cached_input_per_1m ?? from.cached_input_per_1m,
  per_minute: into.per_minute ?? from.per_minute,
  per_1m_chars: into.per_1m_chars ?? from.per_1m_chars,
});

/** One table's models. A model on several rows (text, image, audio) takes its text rates first. */
function readTable(rows: string[][]): Map<string, OpenAiModelRates> {
  const found = new Map<string, OpenAiModelRates>();
  const at = columnsOf(rows[0] ?? []);
  if (!at) return found;
  const body = rows.slice(1).filter((cells) => !cells.every((cell) => SEPARATOR_CELL.test(cell)));
  const isText = (cells: string[]) => at.modality < 0 || (cells[at.modality] ?? '').toLowerCase() === 'text';
  for (const cells of [...body.filter(isText), ...body.filter((row) => !isText(row))]) {
    const id = modelOf(cells[at.model] ?? '');
    if (id) found.set(id, merge(found.get(id) ?? NO_RATES, ratesOf(cells, at)));
  }
  return found;
}

/** Every model the page prices, at its standard rate. */
export function parsePricingPage(markdown: string): Map<string, OpenAiModelRates> {
  const prices = new Map<string, OpenAiModelRates>();
  let table: string[][] = [];
  let skip = false;
  const flush = () => {
    const rows = table;
    table = [];
    if (skip || rows.length === 0) return;
    for (const [id, rates] of readTable(rows)) {
      if (!prices.has(id) && hasRate(rates)) prices.set(id, rates);
    }
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      table.push(cellsOf(line));
      continue;
    }
    flush();
    if (STOP_AT.has(line)) return prices;
    if (HEADING.test(line)) skip = OTHER_TIER.test(line);
  }
  flush();
  return prices;
}
