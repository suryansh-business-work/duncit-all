/**
 * How a suggested question is drawn on Ask Duncit's opening screen: the picture
 * beside it and the line under it. Read from the question's copy key, so the
 * server keeps choosing which questions a role is offered.
 */
export type AskDuncitCardIcon =
  | 'approvals'
  | 'attention'
  | 'chat'
  | 'club'
  | 'health'
  | 'help'
  | 'host'
  | 'jobs'
  | 'members'
  | 'near'
  | 'orders'
  | 'platform'
  | 'pod'
  | 'products'
  | 'profile'
  | 'region'
  | 'stats'
  | 'upcoming'
  | 'venue';

export interface AskDuncitSuggestionCard {
  icon: AskDuncitCardIcon;
  /** Null for a question an admin wrote, which has no line of its own. */
  hintKey: string | null;
}

const card = (icon: AskDuncitCardIcon, hintKey: string): AskDuncitSuggestionCard => ({ icon, hintKey });

const CARDS: Readonly<Record<string, AskDuncitSuggestionCard>> = {
  'askDuncit.suggestions.whatCanIDo': card('help', 'askDuncit.suggestionHints.whatCanIDo'),
  'askDuncit.suggestions.accountHealth': card('health', 'askDuncit.suggestionHints.accountHealth'),
  'askDuncit.suggestions.updateProfile': card('profile', 'askDuncit.suggestionHints.updateProfile'),
  'askDuncit.suggestions.explainThisPod': card('pod', 'askDuncit.suggestionHints.explainThisPod'),
  'askDuncit.suggestions.explainThisClub': card('club', 'askDuncit.suggestionHints.explainThisClub'),
  'askDuncit.suggestions.findPodsNearMe': card('near', 'askDuncit.suggestionHints.findPodsNearMe'),
  'askDuncit.suggestions.myUpcomingPods': card('upcoming', 'askDuncit.suggestionHints.myUpcomingPods'),
  'askDuncit.suggestions.myHostedPods': card('host', 'askDuncit.suggestionHints.myHostedPods'),
  'askDuncit.suggestions.hostPerformance': card('stats', 'askDuncit.suggestionHints.hostPerformance'),
  'askDuncit.suggestions.venueBookings': card('venue', 'askDuncit.suggestionHints.venueBookings'),
  'askDuncit.suggestions.venueHealth': card('health', 'askDuncit.suggestionHints.venueHealth'),
  'askDuncit.suggestions.clubPods': card('club', 'askDuncit.suggestionHints.clubPods'),
  'askDuncit.suggestions.clubMembers': card('members', 'askDuncit.suggestionHints.clubMembers'),
  'askDuncit.suggestions.regionClubs': card('region', 'askDuncit.suggestionHints.regionClubs'),
  'askDuncit.suggestions.brandOrders': card('orders', 'askDuncit.suggestionHints.brandOrders'),
  'askDuncit.suggestions.brandProducts': card('products', 'askDuncit.suggestionHints.brandProducts'),
  'askDuncit.suggestions.gigJobs': card('jobs', 'askDuncit.suggestionHints.gigJobs'),
  'askDuncit.suggestions.pendingWork': card('attention', 'askDuncit.suggestionHints.pendingWork'),
  'askDuncit.suggestions.platformHealth': card('platform', 'askDuncit.suggestionHints.platformHealth'),
  'askDuncit.suggestions.pendingApprovals': card('approvals', 'askDuncit.suggestionHints.pendingApprovals'),
};

const OWN_QUESTION: AskDuncitSuggestionCard = { icon: 'chat', hintKey: null };

export const askDuncitSuggestionCard = (suggestion: { label_key?: string | null }): AskDuncitSuggestionCard =>
  CARDS[suggestion.label_key ?? ''] ?? OWN_QUESTION;
