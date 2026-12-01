import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../shared/labels';

export const TARGET_KEY: KeyMap = {
  LEARNINGS: 'simulatorStudio.publish.targetLearnings',
  SOCIAL: 'simulatorStudio.publish.targetSocial',
};

/** PUBLISHED is in front of members; HANDED_OVER is a draft Marketing still has to send. */
export const PUBLICATION_STATUS_KEY: KeyMap = {
  DRAFT: 'simulatorStudio.publish.statusDraft',
  IN_REVIEW: 'simulatorStudio.publish.statusInReview',
  APPROVED: 'simulatorStudio.publish.statusApproved',
  REJECTED: 'simulatorStudio.publish.statusRejected',
  PUBLISHED: 'simulatorStudio.publish.statusPublished',
  PUBLISHING: 'simulatorStudio.publish.statusPublishing',
  HANDED_OVER: 'simulatorStudio.publish.statusHandedOver',
  FAILED: 'simulatorStudio.publish.statusFailed',
  REPLACED: 'simulatorStudio.publish.statusReplaced',
  UNPUBLISHED: 'simulatorStudio.publish.statusUnpublished',
};

export const PUBLICATION_STATUS_COLOR: StatusColorMap = {
  DRAFT: 'default',
  IN_REVIEW: 'warning',
  APPROVED: 'info',
  REJECTED: 'error',
  PUBLISHED: 'success',
  PUBLISHING: 'info',
  HANDED_OVER: 'secondary',
  FAILED: 'error',
  REPLACED: 'default',
  UNPUBLISHED: 'default',
};

/** What each status means for the people outside, in a sentence. */
export const PUBLICATION_MEANING_KEY: KeyMap = {
  DRAFT: 'simulatorStudio.publish.meansDraft',
  IN_REVIEW: 'simulatorStudio.publish.meansInReview',
  APPROVED: 'simulatorStudio.publish.meansApproved',
  REJECTED: 'simulatorStudio.publish.meansRejected',
  PUBLISHED: 'simulatorStudio.publish.meansPublished',
  PUBLISHING: 'simulatorStudio.publish.meansPublishing',
  HANDED_OVER: 'simulatorStudio.publish.meansHandedOver',
  FAILED: 'simulatorStudio.publish.meansFailed',
  REPLACED: 'simulatorStudio.publish.meansReplaced',
  UNPUBLISHED: 'simulatorStudio.publish.meansUnpublished',
};

/** The keys of publish/simulatorPublication.service.ts on the server. */
export const READINESS_KEY: KeyMap = {
  RENDERED: 'simulatorStudio.publish.readyRendered',
  PRIVACY_REVIEWED: 'simulatorStudio.publish.readyPrivacy',
  TITLE: 'simulatorStudio.publish.readyTitle',
  SOCIAL_ENABLED: 'simulatorStudio.publish.readySocialEnabled',
  CAPTION: 'simulatorStudio.publish.readyCaption',
  LEARNINGS_ENABLED: 'simulatorStudio.publish.readyLearningsEnabled',
  TOPIC: 'simulatorStudio.publish.readyTopic',
  DESCRIPTION: 'simulatorStudio.publish.readyDescription',
  LENGTH: 'simulatorStudio.publish.readyLength',
};

/** Not yet sent for review, or sent back. */
export const SUBMITTABLE: ReadonlySet<string> = new Set(['DRAFT', 'REJECTED']);

/** Approved by a person, or approved and the destination refused it. */
export const PUBLISHABLE: ReadonlySet<string> = new Set(['APPROVED', 'FAILED']);
