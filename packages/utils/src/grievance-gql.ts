/**
 * The grievance GraphQL documents, as SDL strings.
 *
 * mWeb, the native app and the website all raise the same grievance and read
 * the same officer, and each one wraps documents differently (Apollo's `gql`
 * on the apps, a bare `fetch` on the Astro site). Strings are the one form all
 * three accept, so the query lives here once instead of three times — the same
 * trick @duncit/slack uses for SUBMIT_APP_FEEDBACK_SDL.
 *
 * Framework-free on purpose: the native app cannot import a package that pulls
 * in graphql or React.
 */

import type { GrievanceStatus } from './grievance';

export const SUBMIT_GRIEVANCE_SDL = `
  mutation SubmitGrievance($input: SubmitGrievanceInput!) {
    submitGrievance(input: $input) {
      id
      grievance_no
      status
    }
  }
`;

export const GRIEVANCE_OFFICER_SDL = `
  query GrievanceOfficer {
    grievanceOfficer {
      name
      designation
      email
      phone
      address
    }
  }
`;

/** Who runs Duncit, as the Legal portal publishes it. The pet store's own record is separate. */
export const LEGAL_INFO_SDL = `
  query LegalInfo {
    legalInfo {
      legal_name
      entity_type
      registration_no
      gstin
      registered_address
      business_address
      support_email
      support_phone
    }
  }
`;

/**
 * The apps' read of the same record, with the dark-pattern self-audit beside it.
 * Apart from LEGAL_INFO_SDL so the website's flat read stays as it is.
 */
export const LEGAL_INFO_AUDIT_SDL = LEGAL_INFO_SDL.replace(
  'support_phone',
  'support_phone\n      dark_pattern_audit {\n        audited_on\n        certified_by\n        current\n      }',
);

const TRACK_FIELDS = `
      grievance_no
      subject
      status
      resolution
      created_at
      redress_due_at`;

/** The signed-in person's own grievances, newest first. */
export const MY_GRIEVANCES_SDL = `
  query MyGrievances {
    myGrievances {${TRACK_FIELDS}
    }
  }
`;

/** A grievance by its number and the email it was raised with; null when they do not match. */
export const TRACK_GRIEVANCE_SDL = `
  query TrackGrievance($grievance_no: String!, $email: String!) {
    trackGrievance(grievance_no: $grievance_no, email: $email) {${TRACK_FIELDS}
    }
  }
`;

/** The company details a page publishes. A field nobody has filled in is blank. */
export interface PublicLegalInfo {
  legal_name: string;
  entity_type: string;
  registration_no: string;
  gstin: string;
  registered_address: string;
  business_address: string;
  support_email: string;
  support_phone: string;
  /** The yearly dark-pattern self-audit; `current` while its certificate may be shown. */
  dark_pattern_audit?: { audited_on: string; certified_by: string; current: boolean } | null;
}

/** What a complainant may read about their own grievance. */
export interface TrackedGrievance {
  grievance_no: string;
  subject: string;
  status: GrievanceStatus;
  /** The answer; blank until the grievance is closed. */
  resolution: string;
  created_at: string;
  redress_due_at: string;
}

/** What the app and website read to publish the officer block. */
export interface PublicGrievanceOfficer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
}

/** What `submitGrievance` gives back — the reference number is the point of it. */
export interface SubmittedGrievance {
  id: string;
  grievance_no: string;
  status: string;
}
