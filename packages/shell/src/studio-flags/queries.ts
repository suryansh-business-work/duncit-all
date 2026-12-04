import { gql } from '@apollo/client';
import type { FeatureFlag, StudioFlagStudio } from '@duncit/gql-types';

/** What the Studio Options page reads of each flag. */
export type StudioOptionFlag = Pick<FeatureFlag, 'id' | 'key' | 'name' | 'description' | 'enabled'>;

export interface StudioOptionFlagsData {
  studioOptionFlags: StudioOptionFlag[];
}

export interface StudioOptionFlagsVars {
  studio: StudioFlagStudio;
}

export interface SetStudioOptionFlagVars extends StudioOptionFlagsVars {
  key: string;
  enabled: boolean;
}

/** One studio's option flags, in Studio menu order. */
export const STUDIO_OPTION_FLAGS = gql`
  query StudioOptionFlags($studio: StudioFlagStudio!) {
    studioOptionFlags(studio: $studio) {
      id
      key
      name
      description
      enabled
    }
  }
`;

/** Shows or hides one option; the answer updates the cached row by its id. */
export const SET_STUDIO_OPTION_FLAG = gql`
  mutation SetStudioOptionFlag($studio: StudioFlagStudio!, $key: String!, $enabled: Boolean!) {
    setStudioOptionFlag(studio: $studio, key: $key, enabled: $enabled) {
      id
      key
      name
      description
      enabled
    }
  }
`;
