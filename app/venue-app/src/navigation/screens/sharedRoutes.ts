import type { ComponentType } from 'react';

import { AccountHealthScreen } from '@/screens/AccountHealthScreen';
import { AccountScreen } from '@/screens/AccountScreen';
import { AiUsageScreen } from '@/screens/AiUsageScreen';
import { AllSupportTicketsScreen } from '@/screens/AllSupportTicketsScreen';
import { AskDuncitScreen } from '@/screens/AskDuncitScreen';
import { BadgesScreen } from '@/screens/BadgesScreen';
import { CallbackScreen } from '@/screens/CallbackScreen';
import { ChatRoomScreen } from '@/screens/ChatRoomScreen';
import { ChatWithUsScreen } from '@/screens/ChatWithUsScreen';
import { ClubDetailsScreen } from '@/screens/ClubDetailsScreen';
import { CommPreferenceScreen } from '@/screens/CommPreferenceScreen';
import { EarnScreen } from '@/screens/EarnScreen';
import { FaqsScreen } from '@/screens/FaqsScreen';
import { FeedbackScreen } from '@/screens/FeedbackScreen';
import { FollowListScreen } from '@/screens/FollowListScreen';
import { FreelancerProfileScreen } from '@/screens/FreelancerProfileScreen';
import { GigJobDetailScreen } from '@/screens/GigJobDetailScreen';
import { GigJobFormScreen } from '@/screens/GigJobFormScreen';
import { GigJobsScreen } from '@/screens/GigJobsScreen';
import { GrievanceScreen } from '@/screens/GrievanceScreen';
import { LiveChatScreen } from '@/screens/LiveChatScreen';
import { MailPreferenceScreen } from '@/screens/MailPreferenceScreen';
import { MyGigJobsScreen } from '@/screens/MyGigJobsScreen';
import { PodDetailsScreen } from '@/screens/PodDetailsScreen';
import { PoliciesScreen } from '@/screens/PoliciesScreen';
import { PolicyScreen } from '@/screens/PolicyScreen';
import { PostDetailScreen } from '@/screens/PostDetailScreen';
import { PrivacyScreen } from '@/screens/PrivacyScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { PublicProfileScreen } from '@/screens/PublicProfileScreen';
import { SmsPreferenceScreen } from '@/screens/SmsPreferenceScreen';
import { SosScreen } from '@/screens/SosScreen';
import { SupportScreen } from '@/screens/SupportScreen';
import { SupportTicketsScreen } from '@/screens/SupportTicketsScreen';
import { TicketDetailsScreen } from '@/screens/TicketDetailsScreen';
import { VenueChatScreen } from '@/screens/VenueChatScreen';
import { VenueDetailsScreen } from '@/screens/VenueDetailsScreen';
import { WhatsAppPreferenceScreen } from '@/screens/WhatsAppPreferenceScreen';

/**
 * The member app's account, help and shared pages a venue owner reaches from
 * Venue Studio: Profile settings (language, privacy, account deletion), the
 * Studio menu's Help / Gig Jobs / Earn sections, support, chats with hosts and
 * the pod or venue page a request links to.
 */
export const SHARED_ROUTES: Readonly<Record<string, ComponentType<object>>> = {
  Profile: ProfileScreen,
  Account: AccountScreen,
  AccountHealth: AccountHealthScreen,
  CommPreference: CommPreferenceScreen,
  MailPreference: MailPreferenceScreen,
  WhatsAppPreference: WhatsAppPreferenceScreen,
  SmsPreference: SmsPreferenceScreen,
  Privacy: PrivacyScreen,
  AiUsage: AiUsageScreen,
  AskDuncit: AskDuncitScreen,
  Faqs: FaqsScreen,
  Policies: PoliciesScreen,
  Policy: PolicyScreen,
  Support: SupportScreen,
  Sos: SosScreen,
  SupportTickets: SupportTicketsScreen,
  AllSupportTickets: AllSupportTicketsScreen,
  TicketDetails: TicketDetailsScreen,
  Callback: CallbackScreen,
  ChatWithUs: ChatWithUsScreen,
  LiveChat: LiveChatScreen,
  Feedback: FeedbackScreen,
  Grievance: GrievanceScreen,
  GigJobs: GigJobsScreen,
  GigJobDetail: GigJobDetailScreen,
  GigJobForm: GigJobFormScreen,
  MyGigJobs: MyGigJobsScreen,
  Earn: EarnScreen,
  ChatRoom: ChatRoomScreen,
  VenueChat: VenueChatScreen,
  PodDetails: PodDetailsScreen,
  VenueDetails: VenueDetailsScreen,
  // The read-only pages those link to: a host's profile, a club, a post.
  PublicProfile: PublicProfileScreen,
  Follow: FollowListScreen,
  Badges: BadgesScreen,
  ClubDetails: ClubDetailsScreen,
  PostDetail: PostDetailScreen,
  FreelancerProfile: FreelancerProfileScreen,
};
