import type { McpCategoryKey } from './categories';

/**
 * The extra places a tool is listed, besides its own category.
 *
 * Reads about the signed-in person's OWN data whose module is filed under a
 * console category (wallet → Finance, account health → Users & access …).
 * Filed only by module, a member — whose app serves `account`, not those
 * consoles — could never reach them, so "how much is in my wallet?" found no
 * tool. Each one is also offered under the member's `account` category.
 *
 * Every field here is a QUERY that takes no other person's id: the resolver
 * answers for the caller only, so listing it to every member widens nothing.
 * The tool keeps its name and its own category — it is listed in one more
 * place, never moved. Add a field only after checking its resolver is scoped
 * to the caller; writes never belong here.
 */
export const MEMBER_SELF_SERVICE_FIELDS: ReadonlySet<string> = new Set([
  // Users & access
  'myAccountHealth',
  'myAccountDeletionRequest',
  'myVerifications',
  'myVerificationOptions',
  // Finance
  'myPayments',
  'myPayment',
  'myWallet',
  'myWalletTransactions',
  'myWalletStatement',
  'myWithdrawals',
  'myPayoutAccounts',
  // Loyalty
  'myCoinBalance',
  'myCoinTransactions',
  'myGiftCards',
  'myGiftCardOrders',
  'myGiftCardOrder',
  'myCommissionOffers',
  'myCoupons',
  // Hosting
  'myHostRequest',
  'myHostRequests',
  // Communications
  'myMailPreferences',
  'myMarketingConsents',
  'myWhatsappPreference',
  // Venues (as a guest)
  'myRentalBookings',
  'myVenueFoodOrders',
  // Pods (what is live for them, in whichever part they play)
  'myLiveRoles',
  // AI (their own usage and limit)
  'myAiUsage',
  'myAiSwitchedOff',
  // Pod shop (as a buyer)
  'myProductOrders',
  'myPodShopReturns',
]);

const MEMBER_CATEGORY: McpCategoryKey = 'account';

/**
 * Operations a console's own screens send whose module is filed under ANOTHER
 * console's category, keyed `QUERY:name` / `MUTATION:name`. The Marketing
 * console manages app popups, notifications, the status page, live ads and ad
 * approvals and store occasions, writes WhatsApp campaigns on AiSensy's
 * templates, and reads lookups (clubs, locations, categories, users); the Loyalty console manages Finance's coupons; the
 * Uploads console runs Upload
 * Settings, the Media Organizer and the upload operations, all Platform's.
 * Filed by module alone, its connector
 * could reach none of them, so an agent on the Marketing connector could not do
 * everything the Marketing console does. Each is ALSO listed under the console's
 * category — it keeps its name and its own category, and the resolver behind
 * it still decides who may call it, exactly as it does for the console.
 *
 * Kept in step with the console by portal-parity.unit.test.ts, which reads every
 * operation the console's source sends and fails on one its connector cannot reach.
 */
export const CONSOLE_SHARED_FIELDS: ReadonlyArray<readonly [McpCategoryKey, ReadonlySet<string>]> = [
  [
    'marketing',
    new Set([
      // Notifications (filed under the member account).
      'QUERY:notifications',
      'QUERY:notificationsTable',
      'MUTATION:createNotification',
      'MUTATION:deleteNotification',
      // Live ads and ad approvals (the Ads console's module).
      'QUERY:adPricing',
      'QUERY:adRequestsTable',
      'QUERY:liveAdsTable',
      'MUTATION:reviewAdRequest',
      'MUTATION:stopAdRequest',
      'MUTATION:deleteAdRequest',
      'MUTATION:updateAdPricing',
      // Email campaigns: the AI MJML writer.
      'MUTATION:aiCreateOrUpdateMjml',
      // WhatsApp campaigns: AiSensy's catalogue, what a message may say of whoever reads it, and what its forms make there (Communications).
      'QUERY:waCampaignConfigured',
      'QUERY:waCampaignVariables',
      'QUERY:aisensyProjectConfigured',
      'QUERY:aisensyCampaigns',
      'QUERY:aisensyTemplates',
      'MUTATION:createAisensyTemplate',
      'MUTATION:createAisensyCampaign',
      // Occasions also set the e-commerce store's occasion skins.
      'QUERY:storeOccasions',
      'MUTATION:storeSaveOccasions',
      // App popups, the status page and occasional icons (Platform).
      'QUERY:appPopupsTable',
      'MUTATION:createAppPopup',
      'MUTATION:updateAppPopup',
      'MUTATION:deleteAppPopup',
      'QUERY:officialStatusesTable',
      'MUTATION:createOfficialStatus',
      'MUTATION:updateOfficialStatus',
      'MUTATION:deleteOfficialStatus',
      'MUTATION:updateOccasionalIcons',
      'QUERY:branding',
      'QUERY:publicClientConfig',
      // Lookups the console's pickers and audience filters read.
      'QUERY:locations',
      'QUERY:clubs',
      'QUERY:categories',
      'QUERY:users',
    ]),
  ],
  [
    'loyalty',
    new Set([
      // Coupons moved here from Marketing; the module stays Finance's.
      'QUERY:couponsTable',
      'QUERY:coupon',
      'QUERY:couponStats',
      'QUERY:couponRedemptionsTable',
      'QUERY:pods',
      'MUTATION:createCoupon',
      'MUTATION:updateCoupon',
      'MUTATION:deleteCoupon',
      // The city picker of a timed offer's audience.
      'QUERY:locations',
    ]),
  ],
  [
    'communications',
    new Set([
      // Communications › WhatsApp › Numbers and Groups run CRM's linked numbers and groups (@duncit/whatsapp-groups).
      'QUERY:waAccounts',
      'QUERY:waGroups',
      'QUERY:waGroupHistory',
      'QUERY:waGroupInviteLink',
      'MUTATION:waCreateGroup',
      'MUTATION:waPostToGroup',
      'MUTATION:waAddGroupMembers',
      'MUTATION:waRemoveGroupMembers',
      'MUTATION:waPromoteGroupAdmins',
      'MUTATION:waDemoteGroupAdmins',
      'MUTATION:waRenameGroup',
      'MUTATION:waSetGroupDescription',
      'MUTATION:waSetGroupPicture',
      'MUTATION:waResetGroupInviteLink',
    ]),
  ],
  [
    'uploads',
    new Set([
      // Upload Settings and the Media Organizer moved here from Admin and Tech.
      'QUERY:uploadSettings',
      'QUERY:allUploadSettings',
      'MUTATION:updateUploadSettings',
      'QUERY:mediaOrganizerRuns',
      'QUERY:mediaOrganizerFilesTable',
      'MUTATION:startMediaOrganizer',
      'MUTATION:applyMediaOrganizerRun',
      'MUTATION:rollbackMediaOrganizerRun',
      // The upload operations themselves, so an agent on the Uploads connector can put a file up.
      'MUTATION:uploadImageToImagekit',
      'MUTATION:getImagekitAuth',
      'MUTATION:importRemoteImageToImagekit',
      'MUTATION:importRemoteMediaToImagekit',
      'MUTATION:startVideoCompression',
      'QUERY:videoCompressionJob',
    ]),
  ],
];

/** The extra categories a tool is offered under, besides its own. */
export function alsoInFor(fieldName: string, kind: 'QUERY' | 'MUTATION', category: McpCategoryKey): McpCategoryKey[] | undefined {
  const extra: McpCategoryKey[] = [];
  if (kind === 'QUERY' && category !== MEMBER_CATEGORY && MEMBER_SELF_SERVICE_FIELDS.has(fieldName)) extra.push(MEMBER_CATEGORY);
  const key = `${kind}:${fieldName}`;
  for (const [consoleCategory, fields] of CONSOLE_SHARED_FIELDS) {
    if (consoleCategory !== category && fields.has(key)) extra.push(consoleCategory);
  }
  return extra.length > 0 ? extra : undefined;
}

/** Every category a tool is offered under. */
export const categoriesOf = (tool: { category: McpCategoryKey; alsoIn?: readonly McpCategoryKey[] }): readonly McpCategoryKey[] =>
  tool.alsoIn?.length ? [tool.category, ...tool.alsoIn] : [tool.category];
