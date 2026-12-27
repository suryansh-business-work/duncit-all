/** A YouTube address's video id, in any of its usual shapes; '' for anything else. */
export function youtubeId(address: string): string {
  if (!URL.canParse(address)) return '';
  const url = new URL(address);
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be') return url.pathname.slice(1);
  if (host !== 'youtube.com') return '';
  const [, kind, id = ''] = url.pathname.split('/');
  return kind === 'shorts' || kind === 'embed' ? id : (url.searchParams.get('v') ?? '');
}

/** Seconds as a player shows them: 0:07, 1:32. */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
