import { z } from 'zod';
import type { SimulatorPublicationInput } from '@duncit/gql-types';
import { NONE, orNone } from '../../studio/options';

export interface PublishMessages {
  titleLength: string;
  tooLong: (max: number) => string;
}

const TITLE_MIN = 3;
export const TITLE_MAX = 120;

/** What the server asks of a draft. What is still missing to publish it is its readiness, checked when it is sent for review. */
export const publishSchema = (messages: PublishMessages) => {
  const text = (max: number) => z.string().trim().max(max, messages.tooLong(max));
  return z.object({
    target: z.enum(['LEARNINGS', 'SOCIAL']),
    title: z.string().trim().min(TITLE_MIN, messages.titleLength).max(TITLE_MAX, messages.titleLength),
    description: text(1000),
    topic: z.string(),
    language: z.enum(['en', 'hi']),
    audience: text(80),
    application_role: text(60),
    application_version: text(40),
    caption: text(2000),
    replaces_id: z.string(),
  });
};

export type PublishForm = z.infer<ReturnType<typeof publishSchema>>;

export const toPublishForm = (name: string): PublishForm => ({
  target: 'LEARNINGS',
  title: name.slice(0, TITLE_MAX),
  description: '',
  topic: NONE,
  language: 'en',
  audience: '',
  application_role: '',
  application_version: '',
  caption: '',
  replaces_id: NONE,
});

/** A post carries a caption; a learning carries a topic and may take another's place. Neither carries what is the other's. */
export function toPublicationInput(renderId: string, form: PublishForm): SimulatorPublicationInput {
  const { topic, replaces_id, caption, ...shared } = form;
  const own = form.target === 'SOCIAL' ? { caption } : { topic: orNone(topic), replaces_id: orNone(replaces_id) };
  return { render_id: renderId, ...shared, ...own };
}
