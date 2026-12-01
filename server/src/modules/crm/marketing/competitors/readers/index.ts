import { logs } from '@observability/log';
import { SocialApiError } from '../../social/providers/http';
import { noRead, type ReadableSource, type ReadOptions, type ReadWay, type SourceKind, type SourceRead, type SourceReader } from '../competitor.types';
import { readInstagram } from './instagram.reader';
import { readAppStore, readByWebSearch, readGooglePlace, readPlayStore, readTelegram } from './listing.reader';
import { readConnectedAccount, readWhatsappGroup } from './own.reader';
import { readReference, readWebsite } from './website.reader';
import { readYoutube } from './youtube.reader';

/** How each kind of source is read, and by which way its failures are recorded. */
const READERS: Record<SourceKind, { read: SourceReader; by: ReadWay }> = {
  INSTAGRAM: { read: readInstagram, by: 'OFFICIAL_API' },
  YOUTUBE: { read: readYoutube, by: 'OFFICIAL_API' },
  WEBSITE: { read: readWebsite, by: 'PUBLIC_PAGE' },
  REFERENCE: { read: readReference, by: 'PUBLIC_PAGE' },
  FACEBOOK: { read: readByWebSearch, by: 'WEB_SEARCH' },
  THREADS: { read: readByWebSearch, by: 'WEB_SEARCH' },
  X: { read: readByWebSearch, by: 'WEB_SEARCH' },
  LINKEDIN: { read: readByWebSearch, by: 'WEB_SEARCH' },
  PINTEREST: { read: readByWebSearch, by: 'WEB_SEARCH' },
  TELEGRAM: { read: readTelegram, by: 'PUBLIC_PAGE' },
  WHATSAPP_GROUP: { read: readWhatsappGroup, by: 'WHATSAPP' },
  GOOGLE_PLACE: { read: readGooglePlace, by: 'WEB_SEARCH' },
  PLAY_STORE: { read: readPlayStore, by: 'PUBLIC_PAGE' },
  APP_STORE: { read: readAppStore, by: 'OFFICIAL_API' },
};

const MESSAGE_LIMIT = 300;

const reasonOf = (error: unknown): string => (error instanceof SocialApiError || error instanceof Error ? error.message : String(error)).slice(0, MESSAGE_LIMIT);

async function attempt({ read, by }: { read: SourceReader; by: ReadWay }, source: ReadableSource, options: ReadOptions): Promise<SourceRead> {
  try {
    return await read(source, options);
  } catch (error) {
    logs.server.warn('competitors', 'read', { error, source_id: source.id, kind: source.kind });
    return noRead('FAILED', by, reasonOf(error));
  }
}

const CONNECTED = { read: readConnectedAccount, by: 'CONNECTED_ACCOUNT' as const };
/** Networks that read our own account exactly as they read a competitor's, so both sides are measured alike. */
const SAME_FOR_BOTH = new Set<SourceKind>(['INSTAGRAM', 'YOUTUBE']);

/**
 * One read of one source. A failure is a FAILED read with its reason, so one dead
 * account never stops the others. Our own connected account is read as a
 * competitor's would be where the network allows it, else from what its sync kept.
 */
export async function readSource(source: ReadableSource, options: ReadOptions): Promise<SourceRead> {
  if (!source.social_account_id) return attempt(READERS[source.kind], source, options);
  if (!SAME_FOR_BOTH.has(source.kind) || source.handle === source.social_account_id) return attempt(CONNECTED, source, options);
  const read = await attempt(READERS[source.kind], source, options);
  const usable = read.status === 'OK' || read.status === 'PARTIAL';
  return usable && read.read_by === 'OFFICIAL_API' ? read : attempt(CONNECTED, source, options);
}
