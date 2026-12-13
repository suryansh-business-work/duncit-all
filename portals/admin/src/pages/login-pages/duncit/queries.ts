import { gql } from '@apollo/client';
import type { DuncitLoginValues } from './duncit-login.types';

const LOGIN_FIELDS = `
  login_background_image_enabled
  login_background_image_url
  login_background_video_enabled
  login_background_video_url
  updated_at
`;

/** The member app's login backdrop: four of Branding's fields, read on their own. */
export const DUNCIT_LOGIN_PAGE = gql`
  query DuncitLoginPage {
    branding {
      ${LOGIN_FIELDS}
    }
  }
`;

/** Saves only these four — `updateBranding` leaves every field it is not given alone. */
export const UPDATE_DUNCIT_LOGIN_PAGE = gql`
  mutation UpdateDuncitLoginPage($input: UpdateBrandingInput!) {
    updateBranding(input: $input) {
      ${LOGIN_FIELDS}
    }
  }
`;

export interface DuncitLoginPageData {
  branding: (DuncitLoginValues & { updated_at?: string | null }) | null;
}
