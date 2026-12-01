import { useCallback, useState } from 'react';
import type { CampaignChannel } from '../../channels';
import { CAMPAIGN_AUDIENCE_CHECK, type CampaignAudienceCheck, type CampaignDevice } from '../../queries';
import { useSettledQuery } from '../useSettledQuery';
import { toAudienceInput, type AudienceValue } from './audience';

/** Long enough that picking three lists to leave out asks once. */
const SETTLE_MS = 400;

/** What stands between an audience and the next step. NONE, that none is picked, is said by the field itself. */
type Problem = 'NONE' | 'CHECKING' | 'FAILED' | 'NOBODY' | 'NOT_AGREED';
export type AudienceProblem = Exclude<Problem, 'NONE'>;

interface Args {
  channel: CampaignChannel;
  audience: AudienceValue;
  /** App campaigns: the devices it is shown on. */
  devices?: readonly CampaignDevice[];
  /** WhatsApp: the template's variables, which somebody may have nothing for. */
  templateParams?: readonly string[];
  /** WhatsApp: people with no name on record get it too. */
  includeUnnamed?: boolean;
  /** A saved campaign's own messages do not count against its people. */
  campaignId?: string;
}

/** What was agreed to: these people of those. A different answer has to be agreed to again. */
const termsOf = (check: CampaignAudienceCheck | null, asked: string): string => (check ? `${asked}|${check.reachable}|${check.total}` : '');

function problemOf(check: CampaignAudienceCheck | null, state: { idle: boolean; loading: boolean; agreed: boolean }): Problem | null {
  if (state.idle) return 'NONE';
  if (state.loading) return 'CHECKING';
  if (!check) return 'FAILED';
  if (check.reachable === 0) return 'NOBODY';
  return check.reachable < check.total && !state.agreed ? 'NOT_AGREED' : null;
}

/** What is said of it: that nobody can be reached at once, the rest when Next is pressed. */
function saidOf(problem: Problem | null, pressed: boolean): AudienceProblem | null {
  if (problem === 'NOBODY') return problem;
  return pressed && problem !== 'NONE' ? problem : null;
}

/**
 * The audience check: asked as soon as an audience is picked, and what stands
 * between it and the next step. Nobody is left out without somebody saying so.
 */
export function useAudienceGate({ channel, audience, devices, templateParams, includeUnnamed, campaignId }: Readonly<Args>) {
  const input = toAudienceInput(audience);
  const variables = input && { channel, audience: input, devices, template_params: templateParams, campaign_id: campaignId, include_unnamed: includeUnnamed || undefined };
  const { data, error, loading, idle, refetch } = useSettledQuery<{ campaignAudienceCheck: CampaignAudienceCheck }>(CAMPAIGN_AUDIENCE_CHECK, variables, SETTLE_MS);
  const [agreedTo, setAgreedTo] = useState('');
  const [pressed, setPressed] = useState(false);

  const check = data?.campaignAudienceCheck ?? null;
  // Not the template's variables: filling one that leaves nobody out changes nothing that was agreed to.
  const terms = termsOf(check, JSON.stringify([input, devices]));
  const agreed = terms !== '' && agreedTo === terms;
  const problem = problemOf(check, { idle, loading, agreed });

  /** Whether the step may be left; from then on it says what is missing. */
  const verify = useCallback(() => {
    setPressed(true);
    return problem === null;
  }, [problem]);

  return {
    /** What the check is asked: the people behind it are asked for by the same. */
    asked: variables,
    check,
    error,
    loading,
    idle,
    agreed,
    agree: (yes: boolean) => setAgreedTo(yes ? terms : ''),
    recheck: () => refetch().then(() => undefined, () => undefined),
    problem: saidOf(problem, pressed),
    verify,
  };
}

export type AudienceGate = ReturnType<typeof useAudienceGate>;
