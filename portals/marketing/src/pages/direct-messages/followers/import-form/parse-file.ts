import { isSocialHandle } from '@duncit/regex';
import { parseCsv } from '@duncit/utils';
import type { SocialFollowerFileRow } from '../queries';

/**
 * A file of followers as lines for the server, which checks each one again.
 * Read here are Instagram's own export (`followers_1.json`: a list whose
 * entries hold `string_list_data` with the username, its address and when they
 * followed) and a CSV or text file with a username on each line, with or
 * without a header naming its columns.
 */
export type FileProblem = 'EMPTY' | 'FOLLOWING' | 'UNREADABLE';

export interface ParsedFile {
  rows: SocialFollowerFileRow[];
  /** Lines without a usable username. */
  skipped: number;
  problem: FileProblem | null;
}

/** What some editors put before the first character; no part of the first line. */
const BYTE_ORDER_MARK = String.fromCodePoint(0xfeff);

const problem = (kind: FileProblem): ParsedFile => ({ rows: [], skipped: 0, problem: kind });

interface ExportItem {
  title?: unknown;
  string_list_data?: unknown;
}

interface ExportLink {
  href?: unknown;
  value?: unknown;
  timestamp?: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The last part of an address; the text itself when it is none. */
function lastPart(text: string): string {
  if (!text.includes('://') || !URL.canParse(text)) return text;
  const parts = new URL(text).pathname.split('/').filter(Boolean);
  return parts.at(-1) ?? '';
}

/** A username out of an @name or the address of a profile; '' when it is neither. */
export function usernameOf(raw: string): string {
  const path = lastPart(raw.trim());
  const bare = path.startsWith('@') ? path.slice(1) : path;
  return isSocialHandle(bare) ? bare : '';
}

/** A date as it is sent, or nothing when it is none. Instagram's are seconds. */
function dateOf(value: unknown): string | undefined {
  if (typeof value === 'number' && value > 0) return new Date(value * 1000).toISOString();
  const at = words(value) ? new Date(words(value)) : null;
  return at && Number.isFinite(at.getTime()) ? at.toISOString() : undefined;
}

function rowOf(username: string, name: string, followedAt: string | undefined): SocialFollowerFileRow {
  return { username, ...(name ? { name } : {}), ...(followedAt ? { followed_at: followedAt } : {}) };
}

/** One entry of the export; null when it names nobody. */
function exportRow(item: unknown): SocialFollowerFileRow | null {
  const { title, string_list_data: list }: ExportItem = isObject(item) ? item : {};
  const link: ExportLink = Array.isArray(list) && isObject(list[0]) ? list[0] : {};
  const username = [link.value, title, link.href].map((part) => usernameOf(words(part))).find(Boolean);
  return username ? rowOf(username, '', dateOf(link.timestamp)) : null;
}

function kept(lines: readonly (SocialFollowerFileRow | null)[]): ParsedFile {
  const rows = lines.filter((row) => row !== null);
  return rows.length === 0 ? problem('EMPTY') : { rows, skipped: lines.length - rows.length, problem: null };
}

/** The list inside the export: the file itself, or the part of it named after followers. */
function exportList(value: unknown): unknown[] | FileProblem {
  if (Array.isArray(value)) return value;
  if (!isObject(value)) return 'UNREADABLE';
  const named = Object.entries(value).filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]));
  const followers = named.find(([key]) => key.includes('followers'));
  if (followers) return followers[1];
  return named.some(([key]) => key.includes('following')) ? 'FOLLOWING' : 'UNREADABLE';
}

function parseExport(content: string): ParsedFile {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return problem('UNREADABLE');
  }
  const list = exportList(value);
  return Array.isArray(list) ? kept(list.map(exportRow)) : problem(list);
}

const USERNAME_HEADERS = new Set(['username', 'user name', 'handle', 'screen name', 'profile', 'profile url']);
const NAME_HEADERS = new Set(['name', 'full name', 'display name']);
const DATE_HEADERS = new Set(['followed_at', 'followed at', 'followed on', 'date']);

/** Where each column is; without a header the username is the first and there is nothing else to read. */
function columnsOf(first: readonly string[]): { header: boolean; username: number; name: number; date: number } {
  const keys = first.map((key) => key.trim().toLowerCase());
  const username = keys.findIndex((key) => USERNAME_HEADERS.has(key));
  if (username < 0) return { header: false, username: 0, name: -1, date: -1 };
  return { header: true, username, name: keys.findIndex((key) => NAME_HEADERS.has(key)), date: keys.findIndex((key) => DATE_HEADERS.has(key)) };
}

function parseLines(content: string): ParsedFile {
  const lines = parseCsv(content);
  if (lines.length === 0) return problem('EMPTY');
  const at = columnsOf(lines[0]);
  return kept(
    (at.header ? lines.slice(1) : lines).map((cells) => {
      const username = usernameOf(cells[at.username] ?? '');
      return username ? rowOf(username, (cells[at.name] ?? '').trim(), dateOf(cells[at.date])) : null;
    })
  );
}

/** What a file holds: the export when it is JSON, a list of usernames otherwise. */
export function parseFollowersFile(name: string, content: string): ParsedFile {
  const text = content.startsWith(BYTE_ORDER_MARK) ? content.slice(1) : content;
  if (text.trim() === '') return problem('EMPTY');
  return name.toLowerCase().endsWith('.json') ? parseExport(text) : parseLines(text);
}

/** Several files as one list; the first file that cannot be used says what is wrong. */
export function mergeFiles(files: readonly ParsedFile[]): ParsedFile {
  const bad = files.find((file) => file.problem !== null);
  if (bad) return bad;
  return { rows: files.flatMap((file) => file.rows), skipped: files.reduce((sum, file) => sum + file.skipped, 0), problem: files.length === 0 ? 'EMPTY' : null };
}
