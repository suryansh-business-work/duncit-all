import { describe, expect, it } from 'vitest';
import { RequestPolicy, isReadOnlyGraphql, reachableHosts, type RequestFacts } from '../../src/browser/requestPolicy.ts';
import { specOf } from '../helpers/spec.ts';

const GRAPHQL = 'https://api.duncit.test/graphql';
const body = (query: string, rest: Record<string, unknown> = {}): string => JSON.stringify({ query, ...rest });

describe('isReadOnlyGraphql', () => {
  it.each([
    ['a query', 'query Pods { pods { id } }'],
    ['a query without its keyword', '{ pods { id } }'],
    ['several queries', 'query A { a } query B { b }'],
    ['a query and its fragment', 'query A { ...F } fragment F on Query { pods { id } }'],
    ['signing in', 'mutation { login(email: "a", password: "b") { token } }'],
    ['signing in under another name', 'mutation { mine: login(email: "a") { token } }'],
    ['every step of signing in', 'mutation { requestPortalLoginOtp { ok } loginWithPortalOtp { token } completeTwoFactorLogin { token } }'],
  ])('lets %s through', (_what, query) => {
    expect(isReadOnlyGraphql(body(query))).toBe(true);
  });

  it.each([
    ['another mutation', 'mutation { createPod { id } }'],
    ['another mutation under an allowed name', 'mutation { login: deleteUser(id: 1) { id } }'],
    ['a sign-in with something beside it', 'mutation { login { token } deleteUser(id: 1) { id } }'],
    ['a query document that also holds a mutation', 'query A { a } mutation B { createPod { id } }'],
    ['a mutation whose fields are spread in', 'mutation { ...F } fragment F on Mutation { deleteUser(id: 1) { id } }'],
    ['a mutation with an inline spread', 'mutation { login { token } ... on Mutation { deleteUser(id: 1) { id } } }'],
    ['a subscription', 'subscription { podChanged { id } }'],
    ['a schema definition', 'type Query { a: String }'],
    ['words that are not GraphQL', 'drop table users'],
    ['an empty document', ''],
  ])('stops %s', (_what, query) => {
    expect(isReadOnlyGraphql(body(query))).toBe(false);
  });

  it('reads the whole document, not the operation the request says it wants', () => {
    expect(isReadOnlyGraphql(body('query A { a } mutation B { createPod { id } }', { operationName: 'A' }))).toBe(false);
  });

  it('reads every call of a batch', () => {
    expect(isReadOnlyGraphql(JSON.stringify([{ query: '{ a }' }, { query: '{ b }' }]))).toBe(true);
    expect(isReadOnlyGraphql(JSON.stringify([{ query: '{ a }' }, { query: 'mutation { createPod { id } }' }]))).toBe(false);
  });

  it.each([
    ['no body', null],
    ['an empty body', ''],
    ['a body that is not JSON', 'query { a }'],
    ['an empty batch', '[]'],
    ['nothing', 'null'],
    ['a batch holding nothing', '[null]'],
    ['a call without a query, as a persisted one is', JSON.stringify({ extensions: { persistedQuery: { sha256Hash: 'abc' } } })],
    ['a number for a query', JSON.stringify({ query: 1 })],
  ])('stops %s', (_what, raw) => {
    expect(isReadOnlyGraphql(raw)).toBe(false);
  });
});

describe('RequestPolicy', () => {
  const open = new RequestPolicy(specOf().policy);
  const policy = { navigation_hosts: ['app.duncit.test'], resource_hosts: ['cdn.duncit.test', 'api.duncit.test'], graphql_url: GRAPHQL, read_only: true };
  const readOnly = new RequestPolicy(specOf({ policy }).policy);
  const request = (changes: Partial<RequestFacts>): RequestFacts => ({ url: 'https://app.duncit.test/', method: 'GET', navigation: false, body: null, ...changes });

  it('navigates to its own hosts and to a blank page', () => {
    expect(open.allowsNavigation('https://app.duncit.test/pods')).toBe(true);
    expect(open.allowsNavigation('about:blank')).toBe(true);
    expect(open.allowsNavigation('https://cdn.duncit.test/')).toBe(false);
    expect(open.allowsNavigation('about:config')).toBe(false);
    expect(open.allowsNavigation('')).toBe(false);
  });

  it('keeps the top frame on the hosts it may navigate to, even when they may serve files', () => {
    expect(open.judge(request({ url: 'https://cdn.duncit.test/page', navigation: true }))).toBe('BLOCKED_NAVIGATION');
    expect(open.judge(request({ url: 'https://evil.test/', navigation: true }))).toBe('BLOCKED_NAVIGATION');
    expect(open.judge(request({ navigation: true }))).toBe('ALLOW');
  });

  it('lets a page load from its resource hosts and nowhere else', () => {
    expect(open.judge(request({ url: 'https://cdn.duncit.test/a.js' }))).toBe('ALLOW');
    expect(open.judge(request({ url: 'https://evil.test/a.js' }))).toBe('BLOCKED_HOST');
  });

  it('lets an ordinary session write', () => {
    expect(open.judge(request({ method: 'POST', body: body('mutation { createPod { id } }') }))).toBe('ALLOW');
  });

  it.each(['GET', 'HEAD', 'OPTIONS'])('lets a read-only session send %s', (method) => {
    expect(readOnly.judge(request({ method }))).toBe('ALLOW');
  });

  it('lets a read-only session query its own API, and sign in', () => {
    expect(readOnly.judge(request({ url: GRAPHQL, method: 'POST', body: body('{ pods { id } }') }))).toBe('ALLOW');
    expect(readOnly.judge(request({ url: GRAPHQL, method: 'POST', body: body('mutation { login { token } }') }))).toBe('ALLOW');
  });

  it.each([
    ['a mutation', { url: GRAPHQL, method: 'POST', body: body('mutation { createPod { id } }') }],
    ['an unreadable body', { url: GRAPHQL, method: 'POST', body: null }],
    ['a POST that is not to the GraphQL address', { url: 'https://api.duncit.test/upload', method: 'POST', body: body('{ a }') }],
    ['a query sent to another path', { url: `${GRAPHQL}?x=1`, method: 'POST', body: body('{ a }') }],
    ['PUT', { method: 'PUT' }],
    ['DELETE', { method: 'DELETE' }],
  ])('stops a read-only session sending %s', (_what, changes) => {
    expect(readOnly.judge(request(changes))).toBe('BLOCKED_READ_ONLY');
  });

  it('stops every POST of a read-only session whose application has no GraphQL address', () => {
    const none = new RequestPolicy(specOf({ policy: { ...policy, graphql_url: '' } }).policy);
    expect(none.judge(request({ url: 'https://api.duncit.test/graphql', method: 'POST', body: body('{ a }') }))).toBe('BLOCKED_READ_ONLY');
  });
});

describe('RequestPolicy and the pages an application links to', () => {
  const policy = new RequestPolicy(specOf({ policy: { link_hosts: ['legal.duncit.test'], graphql_url: GRAPHQL } }).policy);
  const request = (changes: Partial<RequestFacts>): RequestFacts => ({ url: 'https://legal.duncit.test/policy/terms', method: 'GET', navigation: true, body: null, ...changes });

  it('opens them in the top frame, and lets them load their own files', () => {
    expect(policy.allowsNavigation('https://legal.duncit.test/policy/privacy-policy')).toBe(true);
    expect(policy.judge(request({}))).toBe('ALLOW');
    expect(policy.judge(request({ url: 'https://legal.duncit.test/app.js', navigation: false }))).toBe('ALLOW');
  });

  it.each(['POST', 'PUT', 'DELETE'])('never lets them be sent %s, even in a session that may write', (method) => {
    expect(policy.judge(request({ method, navigation: false }))).toBe('BLOCKED_READ_ONLY');
  });

  it('leaves the application itself writable', () => {
    expect(policy.judge(request({ url: 'https://app.duncit.test/pods', method: 'POST', navigation: false }))).toBe('ALLOW');
  });

  it('reaches nothing more than it names', () => {
    expect(reachableHosts(specOf({ policy: { link_hosts: ['legal.duncit.test'] } }).policy)).toEqual(['app.duncit.test', 'legal.duncit.test', 'cdn.duncit.test']);
    expect(policy.allowsNavigation('https://other.duncit.test/')).toBe(false);
  });
});
