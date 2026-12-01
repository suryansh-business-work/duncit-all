import { Types } from 'mongoose';
import type { GraphQLError } from 'graphql';
import { TutorialModel, TutorialTopicModel } from '../../tutorial.model';
import { tutorialSettingsService } from '../../tutorialSettings.service';
import type { TutorialSettingsInput } from '../../tutorialSettings.validator';

export const VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join.mp4';

export const newId = () => new Types.ObjectId().toHexString();

/** A published learning, unless told otherwise. */
export async function tutorial(over: Record<string, unknown> = {}) {
  await TutorialTopicModel.updateOne({ key: 'joining' }, { $setOnInsert: { key: 'joining', label: 'Joining pods' } }, { upsert: true });
  const doc = await TutorialModel.create({
    title: 'Join a pod',
    description: 'How to join',
    topic: 'joining',
    language: 'en',
    video_url: VIDEO,
    status: 'PUBLISHED',
    ...over,
  });
  return { doc, id: String(doc._id) };
}

/** The settings as they are, with some changed — the input the mutation takes. */
export async function settingsInput(over: Partial<TutorialSettingsInput> = {}): Promise<TutorialSettingsInput> {
  const { effective_max_video_mb: _cap, updated_at: _at, ...current } = await tutorialSettingsService.get();
  return { ...current, ...over } as TutorialSettingsInput;
}

export const changeSettings = async (over: Partial<TutorialSettingsInput>) =>
  tutorialSettingsService.update(await settingsInput(over), 'staff-1');

/** What a call was refused with. */
export async function refusal(run: () => unknown): Promise<GraphQLError> {
  try {
    await run();
  } catch (error) {
    return error as GraphQLError;
  }
  throw new Error('expected a refusal');
}

export const counters = async (id: string) => {
  const doc = await TutorialModel.findById(id).lean();
  if (!doc) throw new Error('tutorial gone');
  return doc;
};
