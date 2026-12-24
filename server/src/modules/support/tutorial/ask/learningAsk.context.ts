import { fenceUntrusted } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { OUTLINE_CHARS, OUTLINE_PLAYLISTS_PER_PORTAL } from './learningAsk.constants';
import type { AskVideo } from './learningAsk.index';
import type { Candidate, Excerpt } from './learningAsk.retrieve';
import { neutralise } from './learningAsk.text';

/** What the model is shown besides the question: the excerpts, the outline of what exists, and how much the person has seen. */

/** `2:05`, `1:02:05`. */
export function clock(totalSec: number): string {
  const seconds = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(seconds / 3600);
  const rest = `${String(Math.floor((seconds % 3600) / 60)).padStart(hours > 0 ? 2 : 1, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/**
 * The excerpts as numbered blocks the answer can cite, inside a fence that
 * tells the model they are data. A title is a person's words too, so it is
 * made safe the same way as the transcript.
 */
export function formatExcerpts(excerpts: readonly Excerpt[]): string {
  if (excerpts.length === 0) return '(no transcript excerpt matches the question)';
  const blocks = excerpts.map(
    (excerpt, index) => `[${index + 1}] "${neutralise(excerpt.candidate.row.title)}" (${excerpt.candidate.video.portal}, at ${clock(excerpt.window.start_sec)})\n${excerpt.text}`
  );
  return fenceUntrusted('learning transcripts', blocks.join('\n\n'));
}

/** The portals and playlists the person may ask about, so a question the videos do not cover can say where to look. */
export function outlineOf(videos: readonly AskVideo[]): string {
  const byPortal = new Map<string, Set<string>>();
  for (const video of videos) {
    const playlists = byPortal.get(video.portal) ?? new Set<string>();
    if (video.playlist) playlists.add(neutralise(video.playlist));
    byPortal.set(video.portal, playlists);
  }
  const lines = [...byPortal].map(([portal, playlists]) => {
    const names = [...playlists];
    const shown = names.slice(0, OUTLINE_PLAYLISTS_PER_PORTAL).join('; ');
    const more = names.length > OUTLINE_PLAYLISTS_PER_PORTAL ? ` (+${names.length - OUTLINE_PLAYLISTS_PER_PORTAL} more)` : '';
    return `- ${portal}: ${shown || 'no playlists'}${more}`;
  });
  return lines.join('\n').slice(0, OUTLINE_CHARS) || '- (none)';
}

/** How much of what the question reads the person has already seen. */
export function watchedNote(candidates: readonly Candidate[]): string {
  const seen = candidates.filter((candidate) => candidate.level !== null).length;
  return `The person has watched ${seen} of the ${candidates.length} videos this question reads.`;
}
