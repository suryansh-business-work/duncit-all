import type { ResultOf } from '@graphql-typed-document-node/core';

import type { CrmAppBuildChannelsDocument } from '@/graphql/crmAppSettings';

/** The portal form's own rules (@duncit/forms): a channel the Duncit bot can see, or empty. */
export {
  makeCrmAppChannelsSchema,
  toCrmAppChannelsForm,
  type CrmAppChannelsValues,
} from '@duncit/forms/schemas';

/** A Slack channel the Duncit bot can see. */
export type SlackChannel = ResultOf<
  typeof CrmAppBuildChannelsDocument
>['crmAppBuildSettings']['channels'][number];
