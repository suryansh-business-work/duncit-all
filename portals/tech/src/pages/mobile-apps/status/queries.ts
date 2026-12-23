import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreStatusRow } from '@duncit/gql-types';

export type { StoreStatusRow };

/** Every application on Android and iOS, read from the stores. `refresh` reads the live versions again. */
export const STORE_STATUS_TABLE: TypedDocumentNode<{ storeStatusTable: StoreStatusRow[] }, { refresh?: boolean }> = gql`
  query StoreStatusTable($refresh: Boolean) {
    storeStatusTable(refresh: $refresh) {
      app
      app_name
      platform
      store
      configured
      version
      build_number
      state
      store_state
      rollout_pct
      live_version
      last_submit_at
      availability
      blockers { key status detail fix }
      warning_count
      error
      fetched_at
    }
  }
`;
