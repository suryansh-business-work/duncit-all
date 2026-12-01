import { gql } from '@apollo/client';
import type { IntelDatabaseIndex, IntelDatabaseInfo } from '@duncit/gql-types';

/** Settings › Database: how big a connected database is, its collections and their indexes (Admin and above). */

export const INTEL_DATABASE_INFO = gql`
  query IntelDatabaseInfo($id: ID!) {
    intelDatabaseInfo(id: $id) {
      connector_id
      database
      storage {
        collections
        documents
        avgDocumentBytes
        dataBytes
        storageBytes
        indexes
        indexBytes
        totalBytes
      }
      permitted
      protected
      error
      collected_at
    }
  }
`;

export const INTEL_DATABASE_COLLECTIONS = gql`
  query IntelDatabaseCollectionsTable($id: ID!, $query: TableQueryInput) {
    intelDatabaseCollectionsTable(id: $id, query: $query) {
      rows {
        name
        documents
        dataBytes
        storageBytes
        indexBytes
        indexes
        avgDocumentBytes
        permitted
        protected_reason
      }
      total
      page
      page_size
    }
  }
`;

export const INTEL_DATABASE_INDEXES = gql`
  query IntelDatabaseIndexes($id: ID!, $collection: String!) {
    intelDatabaseIndexes(id: $id, collection: $collection) {
      name
      fields
      unique
      sparse
      partial
      ttl_seconds
      size_bytes
    }
  }
`;

export interface DatabaseInfoData {
  intelDatabaseInfo: IntelDatabaseInfo;
}
export interface DatabaseIndexesData {
  intelDatabaseIndexes: IntelDatabaseIndex[];
}
