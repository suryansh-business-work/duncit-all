import type { Types } from 'mongoose';
import { POD_VISIBLE_FILTER } from '@utils/hidden';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podRowStatusFilter } from '@modules/pods/pod/pod.rowStatus';
import { ShortLinkModel } from '../shortLink.model';
import { badField, notFound } from '../mediaAsset/mediaAsset.errors';

/**
 * The pod a banner is for, from whatever a person pasted: its id, its short
 * id, a link to its page (/club/<club>/pod/<pod id> or /pod/<pod id>, on any
 * host — the address is only read, never fetched) or a Marketing short link,
 * which is followed once to the page it points at.
 */
export type PodRef = { by: 'id' | 'pod_id' | 'token' | 'code'; value: string };

const OBJECT_ID = /^[a-f\d]{24}$/i;
/** A bare word: a pod's short id or a short-link code. */
const TOKEN = /^[A-Za-z\d][\w-]{2,63}$/;
const SHORT_CODE = /^[A-Za-z\d]{4,32}$/;

function decoded(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

function fromPath(pathname: string): PodRef | null {
  const parts = pathname.split('/').filter(Boolean).map(decoded);
  if (parts.some((part) => part === null)) return null;
  const segments = parts.filter((part): part is string => part !== null);
  const at = segments.lastIndexOf('pod');
  const value = at >= 0 ? segments[at + 1] : undefined;
  if (value) return OBJECT_ID.test(value) ? { by: 'id', value: value.toLowerCase() } : { by: 'pod_id', value: value.toLowerCase() };
  if (segments.length === 1 && SHORT_CODE.test(segments[0])) return { by: 'code', value: segments[0] };
  return null;
}

/** What the pasted text names, or null when it names no pod at all. */
export function parsePodLink(raw: string): PodRef | null {
  const text = raw.trim();
  if (!text) return null;
  if (OBJECT_ID.test(text)) return { by: 'id', value: text.toLowerCase() };
  if (TOKEN.test(text)) return { by: 'token', value: text };
  try {
    return fromPath(new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).pathname);
  } catch {
    return null;
  }
}

type Found = { _id: Types.ObjectId } | null;

const byId = (id: string): Promise<Found> => PodModel.findById(id).select('_id').lean<{ _id: Types.ObjectId }>();
const byPodId = (podId: string): Promise<Found> => PodModel.findOne({ pod_id: podId.toLowerCase() }).select('_id').lean<{ _id: Types.ObjectId }>();

async function viaShortLink(code: string): Promise<Found> {
  const link = await ShortLinkModel.findOne({ code }).select('destination_url').lean<{ destination_url: string }>();
  const next = link ? parsePodLink(link.destination_url) : null;
  // One hop only: a short link pointing at another short link names no pod.
  return next ? lookup(next, false) : null;
}

/** A bare word is tried as a pod short id first, then as a short-link code. */
async function lookup(ref: PodRef, followShortLinks: boolean): Promise<Found> {
  if (ref.by === 'id') return byId(ref.value);
  const pod = ref.by === 'code' ? null : await byPodId(ref.value);
  if (pod || ref.by === 'pod_id' || !followShortLinks) return pod;
  return viaShortLink(ref.value);
}

/**
 * The pod's id, when it may have a banner: it exists, is published (live,
 * not a draft, not waiting on or refused by its venue, not cancelled or
 * settled) and is shown to members. A banner of a hidden pod would put it in
 * front of everybody, so that is refused, not just warned about.
 */
export async function resolveBannerPod(link: string, field: string): Promise<string> {
  const ref = parsePodLink(link);
  const pod = ref ? await lookup(ref, true) : null;
  if (!pod) throw notFound('No pod matches that link.');
  const open = await PodModel.exists({ _id: pod._id, ...podRowStatusFilter('ACTIVE'), ...POD_VISIBLE_FILTER });
  if (!open) throw badField(field, 'This pod is not published and public, so a banner cannot be made for it.');
  return String(pod._id);
}
