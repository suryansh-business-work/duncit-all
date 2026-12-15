import { z } from 'zod';
import { HTTPS_URL, isVobizAppName } from '@duncit/regex';
import type { TelephonyAppInput } from '@duncit/gql-types';
import { AI_PURPOSE, type HookName } from '../labels';
import type { AppRow } from '../queries';

export interface AppFormMessages {
  name: string;
  url: string;
}

/** An Override replaces the computed URL; when it is on, the typed URL must be a full https URL. */
const hookSchema = (m: AppFormMessages) =>
  z
    .object({ override: z.boolean(), url: z.string().trim() })
    .refine((hook) => !hook.override || HTTPS_URL.test(hook.url), { message: m.url, path: ['url'] });

/** The same rules saveTelephonyApp enforces on the server. */
export const makeAppFormSchema = (m: AppFormMessages) =>
  z.object({
    name: z.string().trim().refine(isVobizAppName, m.name),
    method: z.enum(['POST', 'GET']),
    recording_enabled: z.boolean(),
    stream_enabled: z.boolean(),
    ai_prompt_id: z.string().trim(),
    answer: hookSchema(m),
    hangup: hookSchema(m),
    fallback: hookSchema(m),
  });

export type AppFormValues = z.infer<ReturnType<typeof makeAppFormSchema>>;

/** A hook with no server route (a custom application) can only have a typed URL. */
const hookForm = (app: AppRow, hook: HookName) => ({ override: Boolean(app[hook].override_url) || !app[hook].path, url: app[hook].override_url });

export const toAppForm = (app: AppRow): AppFormValues => ({
  name: app.name,
  method: app.answer.method === 'GET' ? 'GET' : 'POST',
  recording_enabled: app.recording_enabled,
  stream_enabled: app.stream_enabled,
  ai_prompt_id: app.ai_prompt_id,
  answer: hookForm(app, 'answer'),
  hangup: hookForm(app, 'hangup'),
  fallback: hookForm(app, 'fallback'),
});

/** The mutation input. An Override switched off is sent empty, so the computed URL is used again. */
export function toAppInput(app: Pick<AppRow, 'id' | 'purpose'>, values: AppFormValues): TelephonyAppInput {
  const override = (hook: HookName) => (values[hook].override ? values[hook].url : '');
  const ai = app.purpose === AI_PURPOSE;
  return {
    ...(app.id ? { id: app.id } : {}),
    purpose: app.purpose,
    name: values.name,
    method: values.method,
    recording_enabled: values.recording_enabled,
    answer_override: override('answer'),
    hangup_override: override('hangup'),
    fallback_override: override('fallback'),
    ...(ai ? { stream_enabled: values.stream_enabled, ai_prompt_id: values.ai_prompt_id } : {}),
  };
}
