import { Kind, parse, type DefinitionNode } from 'graphql';
import { HostRules } from '../net/hosts.ts';
import type { SessionSpec } from './spec.ts';

/**
 * Which requests a page may make, decided before they leave the browser. The
 * egress proxy holds the same host list underneath; this layer knows what the
 * request IS, so it can also keep a production session read-only.
 */

export interface RequestFacts {
  url: string;
  method: string;
  /** The top frame is moving to this address. */
  navigation: boolean;
  body: string | null;
}

export type RequestVerdict = 'ALLOW' | 'BLOCKED_NAVIGATION' | 'BLOCKED_HOST' | 'BLOCKED_READ_ONLY';

/** Every host a session's browser may reach at all: what the egress proxy lets through. */
export const reachableHosts = (policy: SessionSpec['policy']): string[] => [...policy.navigation_hosts, ...policy.link_hosts, ...policy.resource_hosts];

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Signing in changes nothing a customer owns; everything else that mutates is refused. */
const READ_ONLY_MUTATIONS: ReadonlySet<string> = new Set(['login', 'loginWithPortalOtp', 'requestPortalLoginOtp', 'completeTwoFactorLogin']);

/** Queries read. A mutation passes only when every field in it, spelled out, is on the list above. */
function isReadDefinition(definition: DefinitionNode): boolean {
  if (definition.kind === Kind.FRAGMENT_DEFINITION) return true;
  if (definition.kind !== Kind.OPERATION_DEFINITION) return false;
  if (definition.operation === 'query') return true;
  if (definition.operation !== 'mutation') return false;
  return definition.selectionSet.selections.every(
    (selection) => selection.kind === Kind.FIELD && READ_ONLY_MUTATIONS.has(selection.name.value),
  );
}

/** Reads a GraphQL POST: true when nothing in it can change data. Anything unreadable is not. */
export function isReadOnlyGraphql(body: string | null): boolean {
  try {
    const parsed: unknown = JSON.parse(body ?? '');
    const calls = (Array.isArray(parsed) ? parsed : [parsed]) as { query: string }[];
    return calls.length > 0 && calls.every((call) => parse(call.query).definitions.every(isReadDefinition));
  } catch {
    return false;
  }
}

export class RequestPolicy {
  private readonly navigation: HostRules;
  /** Hosts the application links out to: open to read, whatever the session's mode. */
  private readonly links: HostRules;
  private readonly resources: HostRules;
  private readonly graphqlUrl: string;
  private readonly readOnly: boolean;

  constructor(policy: SessionSpec['policy']) {
    this.navigation = new HostRules(policy.navigation_hosts);
    this.links = new HostRules(policy.link_hosts);
    this.resources = new HostRules(reachableHosts(policy));
    this.graphqlUrl = policy.graphql_url;
    this.readOnly = policy.read_only;
  }

  allowsNavigation(url: string): boolean {
    return url === 'about:blank' || this.navigation.allowsUrl(url) || this.links.allowsUrl(url);
  }

  judge(request: RequestFacts): RequestVerdict {
    if (request.navigation && !this.allowsNavigation(request.url)) return 'BLOCKED_NAVIGATION';
    if (!this.resources.allowsUrl(request.url)) return 'BLOCKED_HOST';
    const linkOnly = this.links.allowsUrl(request.url) && !this.navigation.allowsUrl(request.url);
    if ((this.readOnly || linkOnly) && !this.isRead(request)) return 'BLOCKED_READ_ONLY';
    return 'ALLOW';
  }

  private isRead(request: RequestFacts): boolean {
    if (SAFE_METHODS.has(request.method)) return true;
    return this.graphqlUrl !== '' && request.url === this.graphqlUrl && isReadOnlyGraphql(request.body);
  }
}
