/** What the download and share menus make: file names, subtitle and transcript files, and links. */
import { formatTutorialDuration, type CaptionCue } from '@duncit/utils';

/** A title as a file name: no characters a file system refuses, no long runs of spaces, at most 80 characters. */
export function fileNameFor(title: string, extension: string): string {
  const printable = [...title].filter((char) => char.charCodeAt(0) >= 32).join('');
  const clean = printable.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
  return `${clean || 'learning'}.${extension}`;
}

const pad = (value: number, size: number) => String(value).padStart(size, '0');

function srtTime(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)},${pad(safe % 1000, 3)}`;
}

/** A SubRip (.srt) file: numbered cues, a comma before the milliseconds. */
export function cuesToSrt(cues: readonly CaptionCue[]): string {
  return cues.map((cue, index) => `${index + 1}\n${srtTime(cue.start_ms)} --> ${srtTime(cue.end_ms)}\n${cue.text.trim()}\n`).join('\n');
}

/** A plain-text transcript: the title, then each line with the time it is said at. */
export function transcriptText(title: string, cues: readonly CaptionCue[]): string {
  const lines = cues.map((cue) => `[${formatTutorialDuration(cue.start_ms / 1000)}] ${cue.text.replace(/\s*\n\s*/g, ' ').trim()}`);
  return `${title}\n\n${lines.join('\n')}\n`;
}

/** The link to a video, from a base (the page's address without its query): `?t=` the second and `?list=` the playlist. */
export function learningShareUrl(base: string, options: { t?: number | null; list?: string | null } = {}): string {
  const url = new URL(base);
  ['t', 'list', 'c'].forEach((name) => url.searchParams.delete(name));
  if (options.t !== null && options.t !== undefined && options.t >= 1) url.searchParams.set('t', String(Math.floor(options.t)));
  if (options.list) url.searchParams.set('list', options.list);
  return url.toString();
}

/** A WhatsApp message that opens the chooser with the text and link filled in. */
export const whatsappShareUrl = (text: string, link: string): string => `https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`;

/** Ask the browser to save text as a file. */
export function saveText(text: string, fileName: string, type = 'text/plain'): void {
  saveBlob(new Blob([text], { type: `${type};charset=utf-8` }), fileName);
}

export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  saveLink(href, fileName, false);
  // The click has been handed to the browser; the link can go a moment later.
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** Ask the browser to save a link (the server answers it as an attachment). */
export function saveLink(url: string, fileName: string, newTab = true): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  if (newTab) link.target = '_blank';
  document.body.append(link);
  link.click();
  link.remove();
}
