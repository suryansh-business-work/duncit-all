import { badInput } from '@modules/platform/appBuild/releaseGuards';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { recordMobileAudit } from './mobileApp.audit';
import type { IMobileAppState } from './mobileApp.model';
import { mobileAppState } from './mobileApp.state';

/**
 * Google Play's content rating, data safety form and Advertising ID answer are
 * legal declarations a person makes in the Play Console, and Play has no API
 * to read them. A person records here that they did; the server never fills
 * one in, and an assistant over MCP cannot (the tool is on the human-only list).
 */

export const DECLARATION_KEYS = ['CONTENT_RATING', 'DATA_SAFETY', 'AD_ID'] as const;
export type DeclarationKey = (typeof DECLARATION_KEYS)[number];

export interface DeclarationInput {
  key: DeclarationKey;
  /** False takes a recorded answer back. */
  done: boolean;
  /** Required with AD_ID when done: the answer the Play Console shows. */
  ad_id?: 'USES' | 'NONE' | null;
}

function apply(state: IMobileAppState, input: DeclarationInput): void {
  const at = input.done ? new Date() : null;
  if (input.key === 'CONTENT_RATING') state.declarations.content_rating_at = at;
  else if (input.key === 'DATA_SAFETY') state.declarations.data_safety_at = at;
  else state.declarations.ad_id = input.done && input.ad_id ? input.ad_id : 'UNSET';
}

/** Record or take back one Play declaration. Android only. */
export async function recordStoreDeclaration(app: AppBuildApp, input: DeclarationInput, by: string): Promise<IMobileAppState> {
  if (!DECLARATION_KEYS.includes(input.key)) throw badInput(`Unknown declaration “${input.key}”.`);
  if (input.key === 'AD_ID' && input.done && input.ad_id !== 'USES' && input.ad_id !== 'NONE') {
    throw badInput('Say whether the app uses the Advertising ID: Yes or No.');
  }
  const state = await mobileAppState(app, 'ANDROID');
  apply(state, input);
  state.declarations.recorded_by = by;
  state.updated_by = by;
  await state.save();
  await recordMobileAudit({
    app,
    platform: 'ANDROID',
    action: 'DECLARATION_RECORDED',
    summary: `${input.key} ${input.done ? `recorded${input.key === 'AD_ID' ? ` (${input.ad_id})` : ''}` : 'taken back'}`,
    actor: by,
  });
  return state;
}
