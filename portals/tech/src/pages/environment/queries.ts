import { gql, type TypedDocumentNode } from '@apollo/client';
import type { EnvTestRichResult, MutationTestEnvMsg91Args } from '@duncit/gql-types';

export const ENV_ENTRY_FIELDS = `
  id name category description is_default is_active assigned_portals
  config { key value }
  secrets { key present }
  last_used_at last_tested_at last_test_ok created_at updated_at
`;

export const ENV_CATEGORIES = gql`
  query EnvCategories {
    envCategories {
      category
      label
      docUrl
      apiDocsUrl
      description
      groupKey
      groupLabel
      groupDescription
      usedIn
      fields {
        name label tab secret writeOnly number bool phone hint
        description envKey usedIn
        validation { type required min max }
      }
    }
  }
`;

export const ENV_ENTRIES = gql`
  query EnvEntries($filter: EnvEntryFilter) {
    envEntries(filter: $filter) { ${ENV_ENTRY_FIELDS} }
  }
`;

/** Server-side table page (search/sort/filter/paginate) for the Variables tab. */
export const ENV_ENTRIES_TABLE = gql`
  query EnvEntriesTable($query: TableQueryInput) {
    envEntriesTable(query: $query) {
      total
      rows { ${ENV_ENTRY_FIELDS} }
    }
  }
`;

export const CREATE_ENV_ENTRY = gql`
  mutation CreateEnvEntry($input: CreateEnvEntryInput!) {
    createEnvEntry(input: $input) { ${ENV_ENTRY_FIELDS} }
  }
`;

export const UPDATE_ENV_ENTRY = gql`
  mutation UpdateEnvEntry($id: ID!, $input: UpdateEnvEntryInput!) {
    updateEnvEntry(id: $id, input: $input) { ${ENV_ENTRY_FIELDS} }
  }
`;

export const DELETE_ENV_ENTRY = gql`
  mutation DeleteEnvEntry($id: ID!) { deleteEnvEntry(id: $id) }
`;

export const SET_DEFAULT_ENV_ENTRY = gql`
  mutation SetDefaultEnvEntry($id: ID!) {
    setDefaultEnvEntry(id: $id) { ${ENV_ENTRY_FIELDS} }
  }
`;

/** Restore entries from an exported file — matched on category + name. */
export const IMPORT_ENV_ENTRIES = gql`
  mutation ImportEnvEntries($entries: [ImportEnvEntryInput!]!) {
    importEnvEntries(entries: $entries) {
      created
      updated
      skipped
    }
  }
`;

export interface EnvImportResult {
  created: string[];
  updated: string[];
  skipped: string[];
}

export const TEST_ENV_ENTRY = gql`
  mutation TestEnvEntry($id: ID!) {
    testEnvEntry(id: $id) { ok message }
  }
`;

/**
 * One mutation covers every provider whose credentials can be proven with a
 * request — the server dispatches on the entry's own category, so a new
 * provider needs no portal change (see envEntry.connection.ts).
 */
export const TEST_ENV_CONNECTION = gql`
  mutation TestEnvConnection($id: ID!, $input: EnvConnectionTestInput) {
    testEnvConnection(id: $id, input: $input) { ok message details }
  }
`;

const RICH = `{ ok message url data }`;

export const TEST_ENV_EMAIL = gql`
  mutation TestEnvEmail($id: ID!, $to: String!) { testEnvEmail(id: $id, to: $to) ${RICH} }
`;
export const TEST_ENV_IMAGEKIT = gql`
  mutation TestEnvImagekit($id: ID!, $fileBase64: String!, $fileName: String!) {
    testEnvImagekitUpload(id: $id, fileBase64: $fileBase64, fileName: $fileName) ${RICH}
  }
`;
export const TEST_ENV_PEXELS = gql`
  mutation TestEnvPexels($id: ID!, $query: String!) { testEnvPexels(id: $id, query: $query) ${RICH} }
`;
export const TEST_ENV_TWILIO = gql`
  mutation TestEnvTwilio($id: ID!, $to: String!) { testEnvTwilioCall(id: $id, to: $to) ${RICH} }
`;
export const TEST_ENV_VOBIZ = gql`
  mutation TestEnvVobiz($id: ID!, $to: String!) { testEnvVobizCall(id: $id, to: $to) ${RICH} }
`;
export const TEST_ENV_OPENAI = gql`
  mutation TestEnvOpenai($id: ID!, $prompt: String!) { testEnvOpenai(id: $id, prompt: $prompt) ${RICH} }
`;
export const TEST_ENV_GEMINI = gql`
  mutation TestEnvGemini($id: ID!, $prompt: String!) { testEnvGemini(id: $id, prompt: $prompt) ${RICH} }
`;

/** One step of the MSG91 OTP widget — send, retry, verify, or check a token. */
export const TEST_ENV_MSG91: TypedDocumentNode<
  { testEnvMsg91: EnvTestRichResult },
  MutationTestEnvMsg91Args
> = gql`
  mutation TestEnvMsg91($id: ID!, $input: EnvMsg91TestInput!) {
    testEnvMsg91(id: $id, input: $input) ${RICH}
  }
`;

/** Where one entry's test-attempt count stands. `max` 0 is unlimited, and `left` is then null. */
export interface EnvTestAttempts {
  used: number;
  max: number;
  left: number | null;
  window_hours: number;
  resets_at: string | null;
}

export const ENV_TEST_ATTEMPTS: TypedDocumentNode<{ envTestAttempts: EnvTestAttempts }, { id: string }> = gql`
  query EnvTestAttempts($id: ID!) {
    envTestAttempts(id: $id) { used max left window_hours resets_at }
  }
`;

export interface EnvAttemptSettings {
  window_hours: number;
  limits: { category: EnvCategory; label: string; max_attempts: number }[];
  updated_at: string | null;
}

const ENV_ATTEMPT_SETTINGS_FIELDS = `window_hours limits { category label max_attempts } updated_at`;

export const ENV_ATTEMPT_SETTINGS = gql`
  query EnvAttemptSettings {
    envAttemptSettings { ${ENV_ATTEMPT_SETTINGS_FIELDS} }
  }
`;

export const UPDATE_ENV_ATTEMPT_SETTINGS = gql`
  mutation UpdateEnvAttemptSettings($input: EnvAttemptSettingsInput!) {
    updateEnvAttemptSettings(input: $input) { ${ENV_ATTEMPT_SETTINGS_FIELDS} }
  }
`;

export interface RichTestResult {
  ok: boolean;
  message: string;
  url?: string | null;
  data?: string | null;
}

/** Pass/fail plus the findings that did not fit in the headline. */
export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  details: string[];
}

/**
 * The category key as sent by the server's `envCategories` query. Deliberately
 * NOT a client-side union: the server owns the catalogue (CATEGORY_FIELDS in
 * envEntry.fields.ts), so a new category must appear here with no portal edit.
 */
export type EnvCategory = string;

export interface EnvFieldDef {
  name: string;
  label: string;
  /** The app tab it is shown under, e.g. Duncit CRM; null for a field every app shares (shown above the tabs). */
  tab?: string | null;
  secret: boolean;
  /** Never sent back once saved: the form says it is set, and a new value replaces it. Absent from older servers. */
  writeOnly?: boolean;
  number: boolean;
  bool: boolean;
  phone?: boolean;
  hint?: string | null;
  /** Why the value is used (env-registry.json). */
  description?: string | null;
  /** The legacy env key the server resolves to this field, e.g. SMTP_HOST. */
  envKey?: string | null;
  /** Repo files that read this field through its env key. */
  usedIn?: string[];
  /** How the value is checked on save; absent from a server older than the registry. */
  validation?: EnvFieldValidation | null;
}

export interface EnvFieldValidation {
  /** text, url, hostname, email, phone, number, bool, json, pem, list or fingerprints. */
  type: string;
  /** Must be filled when an entry is created. */
  required: boolean;
  min?: number | null;
  max?: number | null;
}

export interface EnvCategoryDef {
  category: EnvCategory;
  label: string;
  fields: EnvFieldDef[];
  /** Repo files that read the category directly. */
  usedIn?: string[];
  docUrl?: string | null;
  apiDocsUrl?: string | null;
  description?: string | null;
  groupKey: string;
  groupLabel: string;
  groupDescription?: string | null;
}

export interface EnvEntry {
  id: string;
  name: string;
  category: EnvCategory;
  description: string | null;
  is_default: boolean;
  is_active: boolean;
  assigned_portals: string[];
  config: { key: string; value: string }[];
  secrets: { key: string; present: boolean }[];
  last_used_at: string | null;
  last_tested_at: string | null;
  last_test_ok: boolean | null;
  created_at: string | null;
  updated_at: string | null;
}
