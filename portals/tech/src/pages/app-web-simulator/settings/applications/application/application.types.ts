import { z } from 'zod';
import type { SimulatorApplicationInput, SimulatorAuthType } from '@duncit/gql-types';
import { isUrlSlug } from '@duncit/regex';
import { hosts, hostsOf, isLocalHost, isPublicHost, lines, linesOf, text, type RuleMessages } from '../../forms/rules';
import type { ApplicationRow } from '../queries';

const KINDS = ['APP', 'PORTAL', 'WEBSITE'] as const;
const ENVIRONMENTS = ['STAGING', 'PRODUCTION', 'DEVELOPMENT', 'LOCAL', 'CUSTOM'] as const;
const AUTH_TYPES: readonly SimulatorAuthType[] = ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'];
const LIST_MAX = 40;

export interface ApplicationMessages extends RuleMessages {
  key: string;
  url: string;
  path: string;
  baseHost: string;
  httpsOnly: string;
  localHost: string;
  signIn: string;
  stagingHost: string;
  productionHost: string;
}

const isWebUrl = (value: string): boolean => URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);
const isHost = (host: string): boolean => isPublicHost(host) || isLocalHost(host);
const isStaging = (host: string): boolean => host.startsWith('staging.');
const isLive = (host: string): boolean => host.endsWith('duncit.com') && !isStaging(host);

const fieldsOf = (m: ApplicationMessages) =>
  z.object({
    key: text(m, 2, 40).toLowerCase().refine(isUrlSlug, m.key),
    name: text(m, 2, 80),
    kind: z.enum(KINDS),
    environment: z.enum(ENVIRONMENTS),
    base_url: text(m, 1, 300).refine(isWebUrl, m.url),
    login_path: text(m, 0, 200).refine((value) => value === '' || value.startsWith('/'), m.path),
    storage_key: text(m, 0, 60),
    graphql_url: text(m, 0, 300).refine((value) => value === '' || isWebUrl(value), m.url),
    auth_types: z.array(z.string()).min(1, m.pickOne),
    allowed_roles: z.array(z.string()),
    navigation_hosts: hosts(m, LIST_MAX, isHost).refine((value) => hostsOf(value).length > 0, m.pickOne),
    resource_hosts: hosts(m, LIST_MAX, isHost),
    privacy_selectors: lines(m, LIST_MAX),
    device_categories: z.array(z.string()),
    recording_allowed: z.boolean(),
    ai_allowed: z.boolean(),
    enabled: z.boolean(),
    notes: text(m, 0, 500),
  });

export type ApplicationForm = z.infer<ReturnType<typeof fieldsOf>>;

type Report = (field: keyof ApplicationForm, message: string) => void;

/** The rules one field cannot check alone; the same ones the server keeps. */
function checkTogether(form: ApplicationForm, m: ApplicationMessages, report: Report): void {
  // Its own message already says what is wrong with the address.
  if (!isWebUrl(form.base_url)) return;
  const { hostname, protocol } = new URL(form.base_url);
  const navigation = hostsOf(form.navigation_hosts);
  const all = [...navigation, ...hostsOf(form.resource_hosts)];
  const local = form.environment === 'LOCAL';
  if (!navigation.includes(hostname)) report('navigation_hosts', m.baseHost);
  if (protocol !== 'https:' && !local) report('base_url', m.httpsOnly);
  if (!local && all.some(isLocalHost)) report('navigation_hosts', m.localHost);
  const signsIn = form.auth_types.some((type) => type !== 'GUEST');
  if (signsIn && !(form.login_path && form.storage_key && form.graphql_url)) report('login_path', m.signIn);
  if (form.environment === 'PRODUCTION' && all.some(isStaging)) report('navigation_hosts', m.stagingHost);
  if (form.environment === 'STAGING' && all.some(isLive)) report('navigation_hosts', m.productionHost);
}

export const applicationSchema = (m: ApplicationMessages) =>
  fieldsOf(m).superRefine((form, ctx) => {
    checkTogether(form, m, (field, message) => ctx.addIssue({ code: 'custom', path: [field], message }));
  });

/** A new application starts switched off, on staging, for guests. */
export const BLANK_APPLICATION: ApplicationForm = {
  key: '',
  name: '',
  kind: 'APP',
  environment: 'STAGING',
  base_url: '',
  login_path: '',
  storage_key: '',
  graphql_url: '',
  auth_types: ['GUEST'],
  allowed_roles: [],
  navigation_hosts: '',
  resource_hosts: '',
  privacy_selectors: '',
  device_categories: [],
  recording_allowed: true,
  ai_allowed: true,
  enabled: false,
  notes: '',
};

/** A stored application, as the form edits it: lists are boxes with one entry a line. */
export const toApplicationForm = (row: ApplicationRow): ApplicationForm => ({
  key: row.key,
  name: row.name,
  kind: KINDS.find((kind) => kind === row.kind) ?? 'APP',
  environment: row.environment,
  base_url: row.base_url,
  login_path: row.login_path,
  storage_key: row.storage_key,
  graphql_url: row.graphql_url,
  auth_types: row.auth_types,
  allowed_roles: row.allowed_roles,
  navigation_hosts: row.navigation_hosts.join('\n'),
  resource_hosts: row.resource_hosts.join('\n'),
  privacy_selectors: row.privacy_selectors.join('\n'),
  device_categories: row.device_categories,
  recording_allowed: row.recording_allowed,
  ai_allowed: row.ai_allowed,
  enabled: row.enabled,
  notes: row.notes,
});

export const toApplicationInput = (form: ApplicationForm): SimulatorApplicationInput => ({
  ...form,
  auth_types: AUTH_TYPES.filter((type) => form.auth_types.includes(type)),
  navigation_hosts: hostsOf(form.navigation_hosts),
  resource_hosts: hostsOf(form.resource_hosts),
  privacy_selectors: linesOf(form.privacy_selectors),
});
