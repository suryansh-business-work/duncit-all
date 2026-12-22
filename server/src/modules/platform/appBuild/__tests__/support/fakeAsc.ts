/**
 * App Store Connect as the release sees it, with the state rules that matter:
 * a name can be written only on an editable app-info record, and a new version
 * brings its own editable record with it. Tests drive the real gateways over
 * this instead of mocking them one by one, so an ordering mistake shows up.
 */
import { AscError } from '../../appStoreConnect.gateway';

const EDITABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'READY_FOR_REVIEW']);

export interface FakeVersion {
  id: string;
  versionString: string;
  state: string;
  buildId: string;
}

export interface FakeAsc {
  versions: FakeVersion[];
  appInfos: { id: string; state: string; name: string; subtitle: string }[];
  /** Builds Apple holds, newest first. */
  builds: { id: string; version: string; buildNumber: string; processingState: string }[];
  submitted: string[];
  /** Every write, as `VERB path`. */
  writes: string[];
  /** Refusals a test queues for the next call whose `VERB path` contains the key. */
  refuse: Map<string, AscError>;
  get: (token: string, path: string) => Promise<any>;
  post: (token: string, path: string, data: any) => Promise<any>;
  patch: (token: string, path: string, data: any) => Promise<any>;
  delete: (token: string, path: string) => Promise<any>;
}

const versionRecord = (v: FakeVersion) => ({ id: v.id, attributes: { appStoreState: v.state, versionString: v.versionString } });

export function fakeAsc(seed: Partial<Pick<FakeAsc, 'versions' | 'appInfos' | 'builds'>> = {}): FakeAsc {
  const items = new Map<string, string[]>();
  const fake: FakeAsc = {
    versions: seed.versions ?? [{ id: 'v-live', versionString: '1.4.0', state: 'READY_FOR_SALE', buildId: 'b-old' }],
    appInfos: seed.appInfos ?? [{ id: 'info-live', state: 'READY_FOR_DISTRIBUTION', name: 'Duncit', subtitle: 'Meet people' }],
    builds: seed.builds ?? [],
    submitted: [],
    writes: [],
    refuse: new Map(),
    get: async (_token, path) => {
      refuseIf(`GET ${path}`);
      if (/^\/apps\/[^/]+\/appStoreVersions/.test(path)) return { data: fake.versions.map(versionRecord) };
      if (/^\/apps\/[^/]+\/appInfos/.test(path)) return { data: fake.appInfos.map((i) => ({ id: i.id, attributes: { state: i.state } })) };
      const info = /^\/appInfos\/([^/]+)\/appInfoLocalizations/.exec(path);
      if (info) {
        const record = fake.appInfos.find((i) => i.id === info[1]);
        return { data: [{ id: `loc-${info[1]}`, attributes: { locale: 'en-US', name: record?.name, subtitle: record?.subtitle } }] };
      }
      if (path.includes('/appStoreVersionLocalizations')) return { data: [] };
      const build = /^\/appStoreVersions\/([^/]+)\/build/.exec(path);
      if (build) {
        const attached = fake.versions.find((v) => v.id === build[1])?.buildId;
        return { data: attached ? { id: attached } : null };
      }
      if (path.startsWith('/builds?')) return { data: fake.builds.map((b) => ({ id: b.id, attributes: { version: b.buildNumber, processingState: b.processingState } })) };
      if (path.includes('/appStoreReviewDetail')) throw new AscError(404, 'none yet');
      if (path.startsWith('/reviewSubmissions?')) return { data: [] };
      const list = /^\/reviewSubmissions\/([^/]+)\/items/.exec(path);
      if (list) return { data: (items.get(list[1]) ?? []).map((id) => ({ relationships: { appStoreVersion: { data: { id } } } })) };
      return { data: [] };
    },
    post: async (_token, path, data) => {
      refuseIf(`POST ${path}`);
      fake.writes.push(`POST ${path}`);
      if (path === '/appStoreVersions') {
        const version = { id: 'v-new', versionString: data.attributes.versionString, state: 'PREPARE_FOR_SUBMISSION', buildId: '' };
        fake.versions.push(version);
        const live = fake.appInfos[0];
        fake.appInfos.push({ ...live, id: 'info-draft', state: 'PREPARE_FOR_SUBMISSION' });
        return { data: { id: version.id } };
      }
      if (path === '/reviewSubmissionItems') {
        const id = data.relationships.reviewSubmission.data.id;
        items.set(id, [...(items.get(id) ?? []), data.relationships.appStoreVersion.data.id]);
      }
      return { data: { id: path === '/reviewSubmissions' ? 'submission-1' : 'new-1' } };
    },
    patch: async (_token, path, data) => {
      refuseIf(`PATCH ${path}`);
      fake.writes.push(`PATCH ${path}`);
      const localization = /^\/appInfoLocalizations\/loc-(.+)$/.exec(path);
      if (localization) writeName(localization[1], data.attributes);
      const attach = /^\/appStoreVersions\/([^/]+)\/relationships\/build$/.exec(path);
      if (attach) {
        const version = fake.versions.find((v) => v.id === attach[1]);
        if (version) version.buildId = data.id;
      }
      const submit = /^\/reviewSubmissions\/([^/]+)$/.exec(path);
      if (submit) fake.submitted.push(...(items.get(submit[1]) ?? []));
      return {};
    },
    delete: async (_token, path) => {
      fake.writes.push(`DELETE ${path}`);
      return {};
    },
  };

  function refuseIf(call: string): void {
    for (const [key, error] of fake.refuse) {
      if (!call.includes(key)) continue;
      fake.refuse.delete(key);
      throw error;
    }
  }

  function writeName(infoId: string, attributes: Record<string, string>): void {
    const record = fake.appInfos.find((i) => i.id === infoId);
    if (!record) throw new AscError(404, 'no such record');
    for (const field of ['name', 'subtitle'] as const) {
      if (attributes[field] === undefined) continue;
      if (!EDITABLE.has(record.state)) throw new AscError(409, `The field '${field}' can not be modified in the current state.`);
      record[field] = attributes[field];
    }
  }

  return fake;
}
