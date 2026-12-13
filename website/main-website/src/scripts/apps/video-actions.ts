/** What a member does with a Learning video besides watching: its subtitles, download and the counts the API keeps. */
import { askApi } from './api';
import { CAPTIONS, DOWNLOAD, MARK_WATCHED, RECORD_PLAY, RECORD_SHARE, type CaptionOwner, type CaptionTrack } from './queries';

export async function loadCaptions(url: string, owner: CaptionOwner, id: string): Promise<CaptionTrack[]> {
  const { videoCaptions } = await askApi<{ videoCaptions: CaptionTrack[] }>(url, CAPTIONS, { owner_kind: owner, owner_id: id });
  return videoCaptions;
}

/** A count the visitor never waits for: a failure is logged and the page goes on. */
export function record(url: string, kind: 'play' | 'watched' | 'share', tutorialId: string): void {
  const query = { play: RECORD_PLAY, watched: MARK_WATCHED, share: RECORD_SHARE }[kind];
  askApi(url, query, { tutorial_id: tutorialId }).catch((error: unknown) => console.warn('tutorial count not recorded', kind, error));
}

/** Asks for the file link and hands it to the browser to save. */
export async function downloadVideo(url: string, tutorialId: string): Promise<void> {
  const { downloadTutorial } = await askApi<{ downloadTutorial: { url: string; file_name: string } }>(url, DOWNLOAD, { tutorial_id: tutorialId });
  const link = document.createElement('a');
  link.href = downloadTutorial.url;
  link.download = downloadTutorial.file_name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}
