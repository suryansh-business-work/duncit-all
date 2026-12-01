import type { SocialPlatform } from '../queries';

/**
 * The steps and rules of every network's prompt, as Localization keys written
 * out in full so the translation gate sees each one. Instagram and Facebook are
 * one Meta app, so they share most steps; Threads is its own app.
 */
const UNLOCK = 'marketing.socialGuide.prompt.unlock';

/** Save the keys, prove them, connect, check: how every network but Meta ends. */
const SAVE_AND_CONNECT = [
  'marketing.socialGuide.prompt.save',
  'marketing.socialGuide.prompt.test',
  'marketing.socialGuide.prompt.connect',
  'marketing.socialGuide.prompt.verify',
] as const;

const META_APP = ['marketing.socialGuide.prompt.metaApp', 'marketing.socialGuide.prompt.metaBasics'] as const;
const META_CONNECT = [
  'marketing.socialGuide.prompt.metaLogin',
  'marketing.socialGuide.prompt.metaConfig',
  'marketing.socialGuide.prompt.metaRoles',
  'marketing.socialGuide.prompt.metaSave',
  'marketing.socialGuide.prompt.test',
  'marketing.socialGuide.prompt.metaWebhook',
  'marketing.socialGuide.prompt.connect',
  'marketing.socialGuide.prompt.verify',
  'marketing.socialGuide.prompt.metaReview',
] as const;

export const GUIDE_STEPS: Readonly<Record<SocialPlatform, readonly string[]>> = {
  INSTAGRAM: [
    UNLOCK,
    'marketing.socialGuide.prompt.instagramCheck',
    ...META_APP,
    'marketing.socialGuide.prompt.instagramUseCase',
    ...META_CONNECT,
  ],
  FACEBOOK: [
    UNLOCK,
    'marketing.socialGuide.prompt.facebookCheck',
    ...META_APP,
    'marketing.socialGuide.prompt.facebookUseCase',
    ...META_CONNECT,
  ],
  THREADS: [
    UNLOCK,
    'marketing.socialGuide.prompt.threadsApp',
    'marketing.socialGuide.prompt.metaBasics',
    'marketing.socialGuide.prompt.threadsPermissions',
    'marketing.socialGuide.prompt.threadsSettings',
    'marketing.socialGuide.prompt.threadsTester',
    'marketing.socialGuide.prompt.threadsKeys',
    ...SAVE_AND_CONNECT,
    'marketing.socialGuide.prompt.threadsReview',
  ],
  YOUTUBE: [
    UNLOCK,
    'marketing.socialGuide.prompt.youtubeProject',
    'marketing.socialGuide.prompt.youtubeApi',
    'marketing.socialGuide.prompt.youtubeConsent',
    'marketing.socialGuide.prompt.youtubeAudience',
    'marketing.socialGuide.prompt.youtubeClient',
    ...SAVE_AND_CONNECT,
    'marketing.socialGuide.prompt.youtubeReview',
  ],
  LINKEDIN: [
    UNLOCK,
    'marketing.socialGuide.prompt.linkedinCheck',
    'marketing.socialGuide.prompt.linkedinApp',
    'marketing.socialGuide.prompt.linkedinVerify',
    'marketing.socialGuide.prompt.linkedinProduct',
    'marketing.socialGuide.prompt.linkedinAuth',
    ...SAVE_AND_CONNECT,
    'marketing.socialGuide.prompt.linkedinReview',
  ],
  X: [
    UNLOCK,
    'marketing.socialGuide.prompt.xApp',
    'marketing.socialGuide.prompt.xPlan',
    'marketing.socialGuide.prompt.xAuth',
    'marketing.socialGuide.prompt.xKeys',
    ...SAVE_AND_CONNECT,
  ],
};

/** What stays with the person, and what Claude must never do, on every network. */
export const GUIDE_RULES: readonly string[] = [
  'marketing.socialGuide.prompt.ruleSignIn',
  'marketing.socialGuide.prompt.ruleSecrets',
  'marketing.socialGuide.prompt.ruleReset',
  'marketing.socialGuide.prompt.ruleMoney',
  'marketing.socialGuide.prompt.ruleLeaveAlone',
  'marketing.socialGuide.prompt.rulePages',
  'marketing.socialGuide.prompt.ruleStuck',
];

/** How the person uses the prompt, in order. */
export const GUIDE_HOW: readonly string[] = [
  'marketing.socialGuide.howCopy',
  'marketing.socialGuide.howPaste',
  'marketing.socialGuide.howStay',
];

/** What the network itself asks for before anything can be connected. */
const NEEDS: Readonly<Record<SocialPlatform, string>> = {
  INSTAGRAM: 'marketing.socialGuide.needInstagram',
  FACEBOOK: 'marketing.socialGuide.needFacebook',
  THREADS: 'marketing.socialGuide.needThreads',
  YOUTUBE: 'marketing.socialGuide.needYoutube',
  LINKEDIN: 'marketing.socialGuide.needLinkedin',
  X: 'marketing.socialGuide.needX',
};

export const guideNeeds = (platform: SocialPlatform): readonly string[] => [
  NEEDS[platform],
  'marketing.socialGuide.beforeSignedIn',
  'marketing.socialGuide.beforeCode',
];
