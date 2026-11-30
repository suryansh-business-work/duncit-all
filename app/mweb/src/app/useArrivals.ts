import { useCampaignClick } from './useCampaignClick';
import { useShortLinkJourney } from './useShortLinkJourney';

/** What brought this visit here: a duncit.com short link, or a campaign's push. Nothing for anybody else. */
export function useArrivals(isAuthed: boolean) {
  useShortLinkJourney(isAuthed);
  useCampaignClick(isAuthed);
}
