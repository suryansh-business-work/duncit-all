import { SHIPPED_CLIENT_KEYS } from '@modules/platform/localization/shipped-keys';
import type { AskDuncitRoleKey } from '../askDuncit.constants';
import { searchTerms } from '../mcp/askDuncit.search';

/**
 * How the app works, for "how do I…" questions: what a thing is, where it lives
 * and the page to open. Built in, so the assistant can answer from the first
 * day — the operators' own knowledge base comes on top and is read first.
 *
 * Screen names are the app's own copy (SHIPPED_CLIENT_KEYS), never typed here,
 * so a renamed screen is renamed in the answer too. Only what is true for every
 * member belongs here: prices, refund terms and policies are read from the pod,
 * the knowledge base or the policy pages, where they are set.
 */

export interface GuideTopic {
  id: string;
  title: string;
  body: string;
  /** App path to open, if there is one. */
  path: string;
  /** Words a question about this would use (English and Hinglish). */
  words: readonly string[];
  /** Only for these roles; empty = everyone. */
  roles: readonly AskDuncitRoleKey[];
}

/** A screen's name as the app shows it. */
const screen = (key: string): string => `“${SHIPPED_CLIENT_KEYS[key] ?? key}”`;

const topic = (id: string, title: string, path: string, words: string, body: string, roles: readonly AskDuncitRoleKey[] = []): GuideTopic => ({
  id,
  title,
  path,
  words: words.split(' '),
  body,
  roles,
});

export const APP_GUIDE: readonly GuideTopic[] = [
  topic('what-is-duncit', 'What Duncit is', '/', 'what duncit kya pod club matlab meaning about use kaise start new naya', 'Duncit brings people together offline. A pod is one get-together with a date, a place (or a meeting link), a host and a limited number of spots. A club is a community around an interest that pods belong to. A venue is a place pods happen at. Members join pods and follow clubs; hosts run pods.'),
  topic('find-pods', 'Finding pods', '/happening-nearby', 'find pod pods nearby near explore search event city dhundo khojo paas discover', 'Home and Explore show upcoming pods in the city chosen at the top left of the screen; tap that city to change it. Search finds pods, clubs and activities by name.'),
  topic('join-pod', 'Joining a pod', '/search', 'join book booking ticket pay payment kaise seat spot reserve', 'Open the pod to see its time, place, price, spots left and terms, then book it there. A paid pod is paid for in the app; a free pod is booked straight away. The ticket stays with the booking.'),
  topic('my-bookings', 'Your bookings', '/pod-history', 'booking bookings ticket history upcoming past joined qr attendance', `${screen('mweb.podHistory.title')} in the menu lists the pods you joined, upcoming and past, each with its ticket and status.`),
  topic('cancel-booking', 'Leaving a pod', '/pod-history', 'cancel booking backout leave refund radd wapas chhodna nikalna back', `Open the pod from ${screen('mweb.podHistory.title')}. When leaving is still possible the option is on the booking, and it shows what you would get back before you confirm. Refund terms are set per pod and by Duncit’s policy, so check them there.`),
  topic('hosting', 'Hosting a pod', '/earn', 'host hosting create pod banao banana start become organise organize event', `Creating a pod needs an approved host profile. Apply under ${screen('mweb.sidebar.earnWithDuncit')}; once approved, switch to host mode from the menu and create the pod there. Without a host profile you can still post a suggestion under ${screen('mweb.podIdeas.podIdeas')}.`),
  topic('create-pod', 'Creating a pod as a host', '/create-pod', 'create pod new banao draft publish', 'In host mode, start a new pod: pick its club and category, the details and pictures, the date and place (a venue or an online meeting), the spots and price, then publish. Unfinished pods are kept as drafts.', ['HOST']),
  topic('pod-ideas', 'Pod ideas', '/pod-ideas', 'idea ideas suggest suggestion pod want', `${screen('mweb.podIdeas.podIdeas')} is where members suggest pods they would like to see and support each other’s.`),
  topic('venue-owner', 'Listing a venue', '/register-venue', 'venue list register owner jagah place cafe space own', `Owners list their place under ${screen('mweb.sidebar.earnWithDuncit')}. After approval, venue mode has its bookings, availability, pricing and earnings.`),
  topic('profile', 'Your profile', '/account', 'profile name photo bio update edit username number phone email address badlo change naam', `${screen('mweb.common.manageAccount')} in the menu edits your name, photo, bio and interests. Changing the phone number or email asks for a code sent to the new one, so that is done there and never in chat.`),
  topic('account-health', 'Account health', '/account/health', 'account health score red yellow green deduction appeal sehat points', 'Account health is a score that goes down for things such as dropping a commitment. Its page lists every adjustment with the reason, and a deduction can be appealed there.'),
  topic('coins', 'Duncit Coin', '/duncit-coin', 'coin coins reward points earn kamao balance loyalty', `${screen('mweb.coin.title')} shows your coins, how you earned them and what they can be used for. The current earning rates are on that page.`),
  topic('gift-cards', 'Gift cards', '/gift-cards', 'gift card cards voucher redeem code buy', `${screen('mweb.giftCards.title')} (when shown in your menu) is where gift cards are bought and redeemed. Never share a card’s code in chat: the code is the card’s value.`),
  topic('coupons', 'Coupons and offers', '/coupons', 'coupon coupons offer offers discount code promo chhoot kupan', `${screen('mweb.coupons.title')} in the menu lists the discount codes you can use, with any running offer and its time left on top. Copy a code and enter it at checkout.`),
  topic('referral', 'Inviting friends', '/referral', 'refer referral invite friend dost code earn bulao', `${screen('mweb.referral.title')} has your invite link and what you get for it.`),
  topic('clubs', 'Clubs', '/clubs', 'club clubs community group follow join chat admin', 'Clubs lists the communities in your city. Following one shows its pods and lets you into its chat; its page says who runs it and what is coming up.'),
  topic('chats', 'Chats', '/chats', 'chat chats message messages group conversation baat', 'Chats has the conversations of the pods you joined and the clubs you follow.'),
  topic('friends', 'People you know', '/contacts', 'friend friends follow follower followers contacts dost people find', `${screen('mweb.contacts.sidebarLabel')} finds people from your contacts who are on Duncit. Follow people from their profile; a private profile has to accept first.`),
  topic('saved', 'Saved items', '/saved', 'save saved bookmark later baad', `${screen('mweb.saved.savedItems')} keeps the pods you saved for later.`),
  topic('verification', 'Verification', '/verification', 'verify verification verified id document identity badge kyc', `${screen('mweb.common.verification')} in the menu is where identity and address are verified. Documents are uploaded there, never in chat.`),
  topic('support', 'Help from a person', '/support', 'support help ticket complaint problem issue call callback shikayat madad talk human emergency sos', `${screen('mweb.sidebar.helpSupport')} has support tickets, live chat and a callback request, and SOS for an emergency during a pod. You can also ask me to hand this chat to the team.`),
  topic('notifications', 'Notification settings', '/account/communication', 'notification notifications whatsapp email sms mail unsubscribe stop band off preference preferences', 'Communication preferences in your account choose what Duncit may send you by notification, email and WhatsApp.'),
  topic('privacy', 'Privacy and your data', '/account/privacy', 'privacy private data download delete account deactivate hata band export', 'Privacy in your account sets who sees your profile, downloads your data and starts closing the account.'),
  topic('change-city', 'Changing your city', '/', 'city location change shahar badlo area zone', 'Tap the city at the top left of the screen and pick another. Home, Explore and “near me” answers follow it.'),
  topic('host-earnings', 'Host earnings and withdrawals', '/host/wallet', 'earning earnings wallet withdraw withdrawal payout money paisa paise bank', 'The host wallet shows what each pod earned after settlement, the balance and withdrawals.', ['HOST']),
  topic('venue-earnings', 'Venue earnings', '/venues/earnings', 'earning earnings wallet withdraw withdrawal payout money paisa paise bank', 'Venue earnings shows what each booking paid and when it is settled.', ['VENUE_OWNER']),
  topic('venue-availability', 'Venue availability and prices', '/venues/availability', 'slot slots availability price pricing calendar time book venue', 'Venue mode has availability (the slots you offer), pricing, booking requests and settings, each on its own page.', ['VENUE_OWNER']),
  topic('gigs', 'Gig jobs', '/gigs', 'gig gigs job jobs work kaam freelance freelancer photographer', 'Gig Jobs lists paid work posted by hosts, venues and brands. Save a freelancer profile to show interest in one.'),
];

const matchesRole = (entry: GuideTopic, role: AskDuncitRoleKey): boolean => entry.roles.length === 0 || entry.roles.includes(role);

const plainWords = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** The topics a question is about, best first. */
export function guideTopics(question: string, role: AskDuncitRoleKey, limit = 3): GuideTopic[] {
  const asked = new Set([...searchTerms(question), ...plainWords(question)]);
  return APP_GUIDE.filter((entry) => matchesRole(entry, role))
    .map((entry) => {
      const titleHits = plainWords(entry.title).filter((word) => word.length > 3 && asked.has(word)).length;
      const wordHits = entry.words.filter((word) => asked.has(word)).length;
      return { entry, score: titleHits * 2 + wordHits };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
}

/** The pages of the app, for a question that names none of them ("what can I do?"). */
export const guideOverview = (role: AskDuncitRoleKey): string =>
  APP_GUIDE.filter((entry) => matchesRole(entry, role))
    .map((entry) => entry.title)
    .join(', ');

export const guideText = (topics: readonly GuideTopic[], appUrl: string): string =>
  topics.map((entry) => `[${entry.title}] ${entry.body} Page: ${appUrl}${entry.path}`).join('\n');
