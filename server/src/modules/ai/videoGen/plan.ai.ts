import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { parseAnswer } from '@modules/ai/reel/reel.director';
import { recordPlanCost } from '@modules/crm/marketing/agents/agent.cost';
import { userActor, withRun, type RunContext } from '@modules/crm/marketing/runs/marketingRun.service';
import { VideoProjectModel, type IVideoProject, type VideoBrief } from './project.model';
import { sanitizePlan, type VideoPlan } from './plan.sanitize';
import { readReview, scorePlan, type VideoScore } from './score';
import { conflict, unavailable, type VideoActor } from './videoGen.shared';
import type { VideoAspect, VideoPlatform } from './videoGen.types';

/**
 * Deep Think. A reasoning model can take a minute or two, longer than a request
 * should stay open, so it runs after the mutation has answered: the project
 * says PLANNING, then READY or FAILED, and the page reads it. A server that
 * restarted half way leaves PLANNING behind, which `planStatusOf` reads as
 * failed once it is too old to still be true.
 */

const PLAN_TOKENS = 8000;
const REVIEW_TOKENS = 2000;
/** Longer than any plan takes; a plan still PLANNING after this was interrupted. */
export const PLAN_STALE_MS = 6 * 60_000;

export const INTERRUPTED = 'Planning was interrupted. Run Deep Think again.';

const PLATFORM_NAME: Record<VideoPlatform, string> = { REELS: 'Instagram Reels', SHORTS: 'YouTube Shorts', LINKEDIN: 'LinkedIn ad' };
const ASPECT_NAME: Record<VideoAspect, string> = { PORTRAIT: 'vertical 9:16', SQUARE: 'square 1:1', LANDSCAPE: 'landscape 16:9' };

const platformOf = (brief: VideoBrief): string => `${PLATFORM_NAME[brief.platform]}, ${ASPECT_NAME[brief.aspect]}`;
const ctaOf = (brief: VideoBrief): string => [brief.cta_label, brief.cta_url].filter(Boolean).join(' — ') || 'choose one that fits';

type Task = 'video.plan' | 'video.review';

/** One AI call as one recorded step, its tokens written onto the run as its cost. */
function ask(run: RunContext, task: Task, label: string, variables: Record<string, string>, context: { projectId: string; userId: string; maxTokens: number }) {
  return run.step(
    task,
    label,
    async () => {
      const [system, user] = await Promise.all([resolvePrompt(task), resolvePrompt(`${task}.user`, variables)]);
      const res = await openaiChat({
        task,
        detail: `video:${context.projectId}`,
        model: system.model || undefined,
        max_tokens: context.maxTokens,
        json: true,
        messages: [
          { role: 'system', content: system.content },
          { role: 'user', content: user.content },
        ],
        user_id: context.userId,
      });
      if (!res.ok) throw unavailable(res.message);
      await recordPlanCost(run, res.model, res.usage);
      const answer = parseAnswer(res.content);
      if (!answer) throw unavailable('The AI answered in a form that could not be read. Run Deep Think again.');
      return answer;
    },
    { tool: task, summarize: (answer) => JSON.stringify(answer).slice(0, 300) }
  );
}

async function think(doc: IVideoProject, run: RunContext, actor: VideoActor): Promise<{ plan: VideoPlan; score: VideoScore | null }> {
  const { brief } = doc;
  const context = { projectId: String(doc._id), userId: actor.id };
  const answer = await ask(
    run,
    'video.plan',
    'Plan the video',
    {
      idea: brief.idea,
      audience: brief.audience || 'people who would enjoy Duncit',
      platform: platformOf(brief),
      length_s: String(brief.length_s),
      tone: brief.tone || 'the brand’s usual: warm and direct',
      cta: ctaOf(brief),
    },
    { ...context, maxTokens: PLAN_TOKENS }
  );
  const plan = sanitizePlan(answer, brief.length_s);
  if (!plan) throw unavailable('The AI planned no scene. Say more about the idea and run Deep Think again.');
  const summary = `${platformOf(brief)}, ${brief.length_s} s, for ${brief.audience || 'a general audience'}: ${brief.idea}`;
  // A plan without its marks is still a plan: the review failing is recorded on the run, not thrown away with the plan.
  const review = await ask(run, 'video.review', 'Review the plan', { brief: summary, plan: JSON.stringify(plan) }, { ...context, maxTokens: REVIEW_TOKENS })
    .then(readReview)
    .catch((error: unknown) => {
      logs.server.warn('video-gen', 'review', { error, project_id: context.projectId });
      return null;
    });
  return { plan, score: review ? scorePlan(plan, review) : null };
}

/** The plan, carried out after the mutation answered; whatever happens ends on the project. */
export async function carryOutPlan(doc: IVideoProject, startedAt: Date, actor: VideoActor): Promise<void> {
  const mine = { _id: doc._id, plan_status: 'PLANNING', plan_started_at: startedAt };
  try {
    const { plan, score } = await withRun(
      { workflow: 'REEL', name: `Deep Think: ${doc.name}`, trigger: 'USER', actor: await userActor(actor) },
      (run) => think(doc, run, actor)
    );
    await VideoProjectModel.updateOne(mine, { $set: { plan, score, takes: [], plan_status: 'READY', plan_error: '', updated_by: actor.email } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Deep Think could not finish.';
    logs.server.warn('video-gen', 'plan', { error, project_id: String(doc._id) });
    await VideoProjectModel.updateOne(mine, { $set: { plan_status: 'FAILED', plan_error: message.slice(0, 400) } });
  }
}

/** Claim the project for planning — one plan at a time — and let it run. */
export async function startPlan(doc: IVideoProject, actor: VideoActor): Promise<IVideoProject> {
  const startedAt = new Date();
  const claimed = await VideoProjectModel.findOneAndUpdate(
    { _id: doc._id, $or: [{ plan_status: { $ne: 'PLANNING' } }, { plan_started_at: { $lt: new Date(Date.now() - PLAN_STALE_MS) } }] },
    { $set: { plan_status: 'PLANNING', plan_started_at: startedAt, plan_error: '' } },
    { new: true }
  );
  if (!claimed) throw conflict('Deep Think is already working on this video.');
  carryOutPlan(claimed, startedAt, actor).catch((error: unknown) => logs.server.error('video-gen', 'carryOutPlan', { error }));
  return claimed;
}

/** PLANNING that is too old to be true reads as failed. */
export function planStatusOf(doc: Pick<IVideoProject, 'plan_status' | 'plan_started_at' | 'plan_error'>, now = Date.now()) {
  const stale = doc.plan_status === 'PLANNING' && now - (doc.plan_started_at?.getTime() ?? 0) > PLAN_STALE_MS;
  return stale ? { plan_status: 'FAILED' as const, plan_error: INTERRUPTED } : { plan_status: doc.plan_status, plan_error: doc.plan_error };
}
