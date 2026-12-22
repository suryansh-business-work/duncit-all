import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreChecklist } from '@duncit/gql-types';

export type { StoreChecklist };
export type StoreChecklistItem = StoreChecklist['items'][number];

const CHECKLIST_FIELDS = gql`
  fragment StoreChecklistFields on StoreChecklist {
    app
    platform
    build_no
    version
    can_submit
    items { key status detail fix }
    declarations { content_rating_at data_safety_at ad_id }
  }
`;

export const STORE_CHECKLIST: TypedDocumentNode<{ storeChecklist: StoreChecklist }> = gql`
  query StoreChecklist($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    storeChecklist(app: $app, platform: $platform) { ...StoreChecklistFields }
  }
  ${CHECKLIST_FIELDS}
`;

export const RECORD_STORE_DECLARATION: TypedDocumentNode<{ recordStoreDeclaration: StoreChecklist }> = gql`
  mutation RecordStoreDeclaration($app: AppBuildApp!, $key: StoreDeclarationKey!, $done: Boolean!, $ad_id: AdIdAnswer) {
    recordStoreDeclaration(app: $app, key: $key, done: $done, ad_id: $ad_id) { ...StoreChecklistFields }
  }
  ${CHECKLIST_FIELDS}
`;
