import type { ResultOf } from '@graphql-typed-document-node/core';

import type {
  CrmAppWaAiJobDocument,
  CrmAppWaGatewayLogsDocument,
  CrmAppWaLeadListsDocument,
  CrmAppWaMessagesDocument,
  CrmAppWaSafetyDocument,
} from '@/graphql/waOps';
import type { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';

/** A linked WhatsApp account, or one being linked. */
export type WaAccount = ResultOf<typeof CrmAppWhatsappAccountsDocument>['waAccounts'][number];
export type WaSafety = ResultOf<typeof CrmAppWaSafetyDocument>['waSafety'];
export type WaLog = ResultOf<typeof CrmAppWaGatewayLogsDocument>['waGatewayLogs']['items'][number];
export type WaMessage = ResultOf<typeof CrmAppWaMessagesDocument>['waMessages']['items'][number];
export type WaAiJob = NonNullable<ResultOf<typeof CrmAppWaAiJobDocument>['waAiJob']>;
export type WaListRow = ResultOf<typeof CrmAppWaLeadListsDocument>['waLeadLists'][number];

/** A group or community a list is limited to. */
export interface WaRef {
  jid: string;
  name: string;
}

/** A value and what it reads as, for a picker. */
export interface WaOption {
  value: string;
  label: string;
}
