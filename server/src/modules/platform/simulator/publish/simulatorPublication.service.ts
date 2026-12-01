import { z } from 'zod';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { TutorialModel, TutorialTopicModel } from '@modules/support/tutorial/tutorial.model';
import { tutorialService } from '@modules/support/tutorial/tutorial.service';
import { tutorialInputSchema, TUTORIAL_MAX_DURATION_SEC } from '@modules/support/tutorial/tutorial.validator';
import { SocialScheduledPostModel } from '@modules/crm/marketing/social/social.publish.model';
import { socialPublishService } from '@modules/crm/marketing/social/social.publish.service';
import { isSimulatorAdmin, isSuperAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { SimulatorRecordingModel } from '../recordings/simulatorRecording.model';
import { SimulatorRenderModel, type ISimulatorRender } from '../renders/simulatorRender.model';
import { visibleRender } from '../renders/simulatorRender.service';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { OBJECT_ID, PUBLICATION_TARGETS } from '../simulator.constants';
import { badInput, conflict, forbidden, idOrNotFound, notFound } from '../simulator.errors';
import type { Timeline } from '../studio/simulatorTimeline';
import { publishCopy } from './simulatorPublishMedia';
import { SimulatorPublicationModel, type ISimulatorPublication } from './simulatorPublication.model';

/** Allowlists for the shared table engine (simulatorPublicationsTable). */
export const PUBLICATION_TABLE: TableEntityConfig = {
  searchFields: ['title', 'topic', 'audience'],
  sortFields: { title: 'title', target: 'target', status: 'status', version: 'version', created_at: 'created_at', published_at: 'published_at' },
  filterFields: { title: { type: 'string' }, target: { type: 'enum' }, status: { type: 'enum' }, language: { type: 'enum' }, project_id: { type: 'string' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

const draftInput = z.object({
  target: z.enum(PUBLICATION_TARGETS),
  render_id: z.string().regex(OBJECT_ID),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).default(''),
  topic: z.string().trim().max(60).default(''),
  language: z.enum(['en', 'hi']).default('en'),
  sort_order: z.number().int().min(0).max(9999).default(0),
  audience: z.string().trim().max(80).default(''),
  application_role: z.string().trim().max(60).default(''),
  application_version: z.string().trim().max(40).default(''),
  caption: z.string().trim().max(2000).default(''),
  /** The published video this one takes the place of. */
  replaces_id: z.union([z.literal(''), z.string().regex(OBJECT_ID)]).default(''),
});

const reviewInput = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().max(500).default('') });

export async function toPublicationPub(doc: ISimulatorPublication) {
  const [requested_by_name, reviewer_name, published_by_name] = await Promise.all(
    [doc.requested_by_id, doc.reviewer_id, doc.published_by_id].map((id) => (id ? auditActorName(id) : Promise.resolve('')))
  );
  return {
    id: String(doc._id),
    target: doc.target,
    status: doc.status,
    render_id: doc.render_id,
    project_id: doc.project_id,
    title: doc.title,
    description: doc.description,
    topic: doc.topic,
    language: doc.language,
    sort_order: doc.sort_order,
    audience: doc.audience,
    application_role: doc.application_role,
    application_version: doc.application_version,
    caption: doc.caption,
    duration_ms: doc.duration_ms,
    version: doc.version,
    replaces_id: doc.replaces_id,
    video_url: doc.video_url,
    thumbnail_url: doc.thumbnail_url,
    tutorial_id: doc.tutorial_id,
    social_post_id: doc.social_post_id,
    requested_by_id: doc.requested_by_id,
    requested_by_name,
    requested_kind: doc.requested_kind,
    reviewer_name,
    review_note: doc.review_note,
    reviewed_at: doc.reviewed_at?.toISOString() ?? null,
    published_by_name,
    published_at: doc.published_at?.toISOString() ?? null,
    error_code: doc.error_code,
    error_message: doc.error_message,
    created_at: doc.created_at.toISOString(),
  };
}

export type PublicationPub = Awaited<ReturnType<typeof toPublicationPub>>;

export interface ReadinessCheck {
  key: string;
  ok: boolean;
}

const log = (doc: ISimulatorPublication, type: string, result: 'OK' | 'FAILED' | 'DENIED', actor: SimulatorActor) =>
  recordSimulatorEvent({
    category: 'PUBLISHING',
    type,
    result,
    actor,
    operation: type,
    project_id: doc.project_id,
    error_code: doc.error_code,
    message: doc.error_message,
    data: { publication: String(doc._id), target: doc.target, title: doc.title, version: doc.version },
  });

async function load(id: string, actor: SimulatorActor): Promise<ISimulatorPublication> {
  const doc = await SimulatorPublicationModel.findById(idOrNotFound(id, 'publication'));
  if (!doc) throw notFound('publication');
  const mine = doc.requested_by_id === actor.id || isSimulatorAdmin(actor) || actor.permissions.has('simulator.video.publish');
  if (!mine) throw notFound('publication');
  return doc;
}

async function recordingsApproved(render: ISimulatorRender): Promise<boolean> {
  const ids = [...new Set((render.timeline as Timeline).clips.map((clip) => clip.recording_id))];
  const approved = await SimulatorRecordingModel.countDocuments({ _id: { $in: ids }, privacy_status: 'APPROVED' });
  return ids.length > 0 && approved === ids.length;
}

type Draft = Pick<ISimulatorPublication, 'target' | 'title' | 'description' | 'topic' | 'caption' | 'render_id'>;

/** Everything that must be true before anybody outside sees the video. */
async function readiness(draft: Draft): Promise<ReadinessCheck[]> {
  const { publishing } = await simulatorSettings();
  const render = await SimulatorRenderModel.findById(draft.render_id);
  const checks: ReadinessCheck[] = [
    { key: 'RENDERED', ok: render?.status === 'COMPLETED' && render.file_id !== '' && render.codec === 'h264' },
    { key: 'PRIVACY_REVIEWED', ok: render !== null && (await recordingsApproved(render)) },
    { key: 'TITLE', ok: draft.title.length >= 3 },
  ];
  if (draft.target === 'SOCIAL') {
    return [...checks, { key: 'SOCIAL_ENABLED', ok: publishing.social_enabled }, { key: 'CAPTION', ok: draft.caption !== '' }];
  }
  const topic = draft.topic !== '' && (await TutorialTopicModel.exists({ key: draft.topic })) !== null;
  return [
    ...checks,
    { key: 'LEARNINGS_ENABLED', ok: publishing.learnings_enabled },
    { key: 'TOPIC', ok: topic },
    { key: 'DESCRIPTION', ok: draft.description !== '' },
    { key: 'LENGTH', ok: (render?.duration_ms ?? Infinity) <= TUTORIAL_MAX_DURATION_SEC * 1000 },
  ];
}

const assertReady = (checks: readonly ReadinessCheck[]): void => {
  const missing = checks.filter((check) => !check.ok).map((check) => check.key);
  if (missing.length > 0) throw conflict(`This video is not ready to publish: ${missing.join(', ')}.`, 'NOT_READY');
};

async function previousOf(replacesId: string, target: string): Promise<ISimulatorPublication | null> {
  if (!replacesId) return null;
  const doc = await SimulatorPublicationModel.findOne({ _id: replacesId, target, status: 'PUBLISHED' });
  if (!doc) throw badInput('Pick a published tutorial to replace.', 'replaces_id');
  return doc;
}

interface Copies {
  video_url: string;
  thumbnail_url: string;
}

async function copiesOf(doc: ISimulatorPublication, render: ISimulatorRender, actor: SimulatorActor): Promise<Copies> {
  if (doc.video_url) return { video_url: doc.video_url, thumbnail_url: doc.thumbnail_url };
  const name = doc.title.replaceAll(/[^\w -]+/g, '').trim().replaceAll(/\s+/g, '-').slice(0, 60) || 'video';
  const video_url = await publishCopy(render.file_id, `${name}.mp4`, 'video/mp4', actor.id);
  const thumbnail_url = await publishCopy(render.poster_file_id, `${name}.jpg`, 'image/jpeg', actor.id);
  return { video_url, thumbnail_url };
}

/** Writes the learning through Support's own service, so Support's own rules apply; then reads it back. */
async function toLearnings(doc: ISimulatorPublication, copies: Copies, actor: SimulatorActor): Promise<void> {
  const input = await validate(tutorialInputSchema, {
    title: doc.title,
    description: doc.description,
    topic: doc.topic,
    language: doc.language,
    ...copies,
    duration_sec: Math.round(doc.duration_ms / 1000),
    status: 'PUBLISHED',
    sort_order: doc.sort_order,
  });
  const previous = await previousOf(doc.replaces_id, 'LEARNINGS');
  const saved = previous?.tutorial_id ? await tutorialService.update(previous.tutorial_id, input) : await tutorialService.create(input, actor.id);
  const live = await TutorialModel.findById(saved.id).lean();
  if (live?.status !== 'PUBLISHED' || live.video_url !== copies.video_url) throw conflict('Support Learnings did not confirm the video.', 'NOT_CONFIRMED');
  doc.set({ status: 'PUBLISHED', tutorial_id: saved.id });
  if (previous) {
    previous.status = 'REPLACED';
    await previous.save();
  }
}

/** A draft in Marketing's Social Calendar. Marketing sends it; nothing goes to a network from here. */
async function toSocial(doc: ISimulatorPublication, copies: Copies, render: ISimulatorRender, actor: SimulatorActor): Promise<void> {
  const post = await socialPublishService.create(
    {
      text: doc.caption,
      media: [{ url: copies.video_url, type: 'VIDEO', width: render.width, height: render.height, duration_s: Math.round(render.duration_ms / 1000) }],
      account_ids: [],
      mode: 'DRAFT',
      needs_approval: true,
    },
    actor.id
  );
  if (!(await SocialScheduledPostModel.exists({ _id: post.id }))) throw conflict('The Social Calendar did not confirm the draft.', 'NOT_CONFIRMED');
  doc.set({ status: 'HANDED_OVER', social_post_id: post.id });
}

const CLAIM_MS = 10 * 60_000;

/** Takes the publication for one sender. A row whose sender died is free again after ten minutes. */
async function claim(doc: ISimulatorPublication): Promise<ISimulatorPublication> {
  const claimed = await SimulatorPublicationModel.findOneAndUpdate(
    { _id: doc._id, $or: [{ status: { $in: ['APPROVED', 'FAILED'] } }, { status: 'PUBLISHING', updated_at: { $lt: new Date(Date.now() - CLAIM_MS) } }] },
    { $set: { status: 'PUBLISHING' } },
    { new: true }
  );
  if (!claimed) throw conflict('This video is being published right now.', 'PUBLISHING');
  return claimed;
}

async function send(doc: ISimulatorPublication, actor: SimulatorActor): Promise<void> {
  try {
    const render = await SimulatorRenderModel.findById(doc.render_id);
    if (!render) throw notFound('render');
    const copies = await copiesOf(doc, render, actor);
    doc.set(copies);
    if (doc.target === 'LEARNINGS') await toLearnings(doc, copies, actor);
    else await toSocial(doc, copies, render, actor);
  } catch (error) {
    doc.set({ status: 'FAILED', error_code: 'PUBLISH_FAILED', error_message: error instanceof Error ? error.message : 'The destination refused the video' });
    await doc.save();
    await log(doc, 'PUBLISH_FAILED', 'FAILED', actor);
    throw error;
  }
  doc.set({ published_by_id: actor.id, published_at: new Date(), error_code: '', error_message: '' });
  await doc.save();
  await log(doc, 'PUBLISHED', 'OK', actor);
}

export const simulatorPublicationService = {
  async table(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const scope = isSimulatorAdmin(actor) || actor.permissions.has('simulator.video.publish') ? {} : { requested_by_id: actor.id };
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorPublication>(SimulatorPublicationModel, scope, query, PUBLICATION_TABLE);
    return { rows: await Promise.all(docs.map(toPublicationPub)), total, page, page_size };
  },

  get: async (id: string, actor: SimulatorActor) => toPublicationPub(await load(id, actor)),

  async check(id: string, actor: SimulatorActor) {
    const checks = await readiness(await load(id, actor));
    return { ready: checks.every((check) => check.ok), checks };
  },

  /** The topics Support files learnings under. */
  async topics() {
    const rows = await TutorialTopicModel.find({ is_active: { $ne: false } }).sort({ sort_order: 1, label: 1 }).lean();
    return rows.map((row) => ({ key: row.key, label: row.label }));
  },

  async create(raw: unknown, actor: SimulatorActor): Promise<PublicationPub> {
    const input = await validate(draftInput, raw);
    const render = await visibleRender(input.render_id, actor);
    if (render.status !== 'COMPLETED') throw conflict('The video has not finished rendering.', 'NOT_READY');
    const previous = await previousOf(input.replaces_id, input.target);
    const doc = await SimulatorPublicationModel.create({
      ...input,
      project_id: render.project_id,
      duration_ms: render.duration_ms,
      version: (previous?.version ?? 0) + 1,
      requested_by_id: actor.id,
      requested_kind: actor.kind,
    });
    await log(doc, 'DRAFT_CREATED', 'OK', actor);
    return toPublicationPub(doc);
  },

  /** Asks for a person's approval. Refused until everything checkable is right. */
  async submit(id: string, actor: SimulatorActor): Promise<PublicationPub> {
    const doc = await load(id, actor);
    if (doc.status !== 'DRAFT' && doc.status !== 'REJECTED') throw conflict('This has already been sent for review.', 'NOT_A_DRAFT');
    assertReady(await readiness(doc));
    doc.set({ status: 'IN_REVIEW', reviewer_id: '', review_note: '', reviewed_at: null });
    await doc.save();
    await log(doc, 'REVIEW_REQUESTED', 'OK', actor);
    return toPublicationPub(doc);
  },

  /** A person's decision. An AI never makes it, and nobody makes it for their own request when that is switched on. */
  async review(id: string, raw: unknown, actor: SimulatorActor): Promise<PublicationPub> {
    const input = await validate(reviewInput, raw);
    const doc = await load(id, actor);
    if (actor.kind === 'AI') throw forbidden('Only a person can approve a video.', 'HUMAN_ONLY');
    if (doc.status !== 'IN_REVIEW') throw conflict('This is not waiting for review.', 'NOT_IN_REVIEW');
    const { publishing } = await simulatorSettings();
    // The Super Admin may: a team of one could otherwise publish nothing.
    const own = doc.requested_by_id === actor.id && doc.requested_kind === 'HUMAN' && !isSuperAdmin(actor);
    if (publishing.separate_approver && own) throw forbidden('Somebody else has to approve your own video.', 'OWN_REQUEST');
    doc.set({ status: input.decision, reviewer_id: actor.id, review_note: input.note, reviewed_at: new Date() });
    await doc.save();
    await log(doc, input.decision, input.decision === 'APPROVED' ? 'OK' : 'DENIED', actor);
    return toPublicationPub(doc);
  },

  /** Sends an approved video out. It is PUBLISHED only once the destination says so. */
  async publish(id: string, actor: SimulatorActor): Promise<PublicationPub> {
    const doc = await load(id, actor);
    const approved = ['APPROVED', 'FAILED', 'PUBLISHING'].includes(doc.status) && doc.reviewer_id !== '';
    if (!approved) throw conflict('A person has to approve this video first.', 'NOT_APPROVED');
    assertReady(await readiness(doc));
    const claimed = await claim(doc);
    await send(claimed, actor);
    return toPublicationPub(claimed);
  },

  /** Takes a learning out of members' sight. The row, the file and the history stay. */
  async unpublish(id: string, actor: SimulatorActor): Promise<PublicationPub> {
    const doc = await load(id, actor);
    if (doc.status !== 'PUBLISHED') throw conflict('This video is not published.', 'NOT_PUBLISHED');
    await TutorialModel.updateOne({ _id: doc.tutorial_id }, { $set: { status: 'DRAFT' } });
    doc.status = 'UNPUBLISHED';
    await doc.save();
    await log(doc, 'UNPUBLISHED', 'OK', actor);
    return toPublicationPub(doc);
  },
};
