import type { CampaignAudienceCheck } from '../../queries';

/** Everybody the message could be written to: whoever it reaches, and whoever only an empty variable leaves out. */
export const writableIn = ({ reachable, skips }: CampaignAudienceCheck): number => reachable + (skips.find(({ reason }) => reason === 'MISSING_VARIABLE')?.count ?? 0);

/** How many of them have nothing for a variable; null while that is not known. */
export function withoutVariable(check: CampaignAudienceCheck | null | undefined, name: string): number | null {
  const found = check?.variables.find((variable) => variable.name === name);
  return check && found ? writableIn(check) - found.count : null;
}
