import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StudioApp } from '@duncit/gql-types';

/** One studio app as this page reads it: what it is, and its store pages (null while nothing is live there). */
export type StudioAppEntry = Pick<StudioApp, 'app' | 'studio' | 'name' | 'play_store_url' | 'app_store_url'>;

/** The public list the apps and websites read too, so the admin sees exactly what members are offered. */
export const STUDIO_APPS: TypedDocumentNode<{ studioApps: StudioAppEntry[] }> = gql`
  query AdminStudioApps {
    studioApps {
      app
      studio
      name
      play_store_url
      app_store_url
    }
  }
`;
