/**
 * Run with `node --test scripts/lib/signoz-dashboards.test.mjs`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  buildDashboard,
  dashboardPath,
  dashboardTitle,
  listSurfaces,
  pushDashboards,
  readList,
  surfaceFilter,
} from './signoz-dashboards.mjs';

const CONFIG = readFileSync(new URL('../../packages/logs/src/config.ts', import.meta.url), 'utf8');

describe('readList', () => {
  it('reads quoted entries and skips commented text', () => {
    const src = "export const APPS = [\n  'a', // 'not-me'\n  'b',\n] as const;";
    assert.deepEqual(readList(src, 'APPS'), ['a', 'b']);
  });
  it('throws when the list is missing', () => {
    assert.throws(() => readList('const X = 1;', 'PORTALS'), /PORTALS not found/);
  });
});

describe('listSurfaces', () => {
  const surfaces = listSurfaces(CONFIG);
  it('has one surface per app and per portal in @duncit/logs', () => {
    assert.equal(surfaces.length, readList(CONFIG, 'APPS').length + readList(CONFIG, 'PORTALS').length);
    assert.ok(surfaces.some((s) => s.kind === 'app' && s.key === 'crmApp'));
    assert.ok(surfaces.some((s) => s.kind === 'portal' && s.key === 'partners-app'));
  });
  it('gives every surface its own file path and title', () => {
    assert.equal(new Set(surfaces.map(dashboardPath)).size, surfaces.length);
    assert.equal(new Set(surfaces.map(dashboardTitle)).size, surfaces.length);
  });
});

describe('surfaceFilter', () => {
  it('scopes a portal by app and portal attributes', () => {
    assert.equal(
      surfaceFilter('portal', 'crm'),
      "attributes_string['app'] = 'portal' AND attributes_string['portal'] = 'crm'",
    );
  });
  it('scopes an app by the app attribute alone', () => {
    assert.equal(surfaceFilter('app', 'mobileApp'), "attributes_string['app'] = 'mobileApp'");
  });
  it('keeps console-bridged server logs (no app attribute) on the server dashboard', () => {
    const filter = surfaceFilter('app', 'server');
    assert.match(filter, /attributes_string\['app'\] = 'server'/);
    assert.match(filter, /'duncit-server', 'duncit-server-staging'/);
  });
  it('refuses a key that is not a plain identifier', () => {
    assert.throws(() => surfaceFilter('portal', "crm' OR 1=1 --"), /Unsafe surface key/);
  });
});

describe('buildDashboard', () => {
  const crm = buildDashboard({ kind: 'portal', key: 'crm', filter: surfaceFilter('portal', 'crm') });
  const server = buildDashboard({ kind: 'app', key: 'server', filter: surfaceFilter('app', 'server') });

  it('scopes every widget query to its surface and the time range', () => {
    for (const w of crm.widgets) {
      const sql = w.query.clickhouse_sql[0].query;
      assert.ok(sql.includes("attributes_string['portal'] = 'crm'"), w.id);
      assert.ok(sql.includes('{{.start_timestamp_nano}}'), w.id);
    }
  });
  it('lays out exactly the widgets it has, with no overlap in a row', () => {
    assert.deepEqual(crm.layout.map((l) => l.i), crm.widgets.map((w) => w.id));
    for (const l of crm.layout) assert.ok(l.x + l.w <= 12, l.i);
  });
  it('adds the app-version table for client surfaces only', () => {
    assert.ok(crm.widgets.some((w) => w.id === 'by-version'));
    assert.ok(!server.widgets.some((w) => w.id === 'by-version'));
    assert.equal(server.layout.find((l) => l.i === 'by-environment').w, 12);
  });
  it('titles and tags the dashboard by surface', () => {
    assert.equal(crm.title, 'Duncit — Portal: crm');
    assert.deepEqual(crm.tags, ['duncit', 'portal', 'crm']);
    assert.equal(server.title, 'Duncit — App: server');
  });
});

describe('pushDashboards', () => {
  const fakeFetch = (existing, calls) => async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', key: init.headers['SIGNOZ-API-KEY'] });
    const body = init.method ? {} : { data: existing };
    return { ok: true, status: 200, json: async () => body, text: async () => '' };
  };

  it('updates a dashboard whose title exists and creates the rest', async () => {
    const calls = [];
    const result = await pushDashboards([{ title: 'A' }, { title: 'B' }], {
      baseUrl: 'https://signoz.example/',
      apiKey: 'k',
      fetchImpl: fakeFetch([{ id: 'id-a', data: { title: 'A' } }], calls),
    });
    assert.deepEqual(result, { created: 1, updated: 1 });
    assert.deepEqual(calls.map((c) => `${c.method} ${c.url}`), [
      'GET https://signoz.example/api/v1/dashboards',
      'PUT https://signoz.example/api/v1/dashboards/id-a',
      'POST https://signoz.example/api/v1/dashboards',
    ]);
    assert.ok(calls.every((c) => c.key === 'k'));
  });

  it('stops with the status and body when SigNoz refuses', async () => {
    const fetchImpl = async () => ({ ok: false, status: 401, text: async () => 'bad key' });
    await assert.rejects(
      pushDashboards([{ title: 'A' }], { baseUrl: 'https://s', apiKey: 'x', fetchImpl }),
      /GET https:\/\/s\/api\/v1\/dashboards → 401 bad key/,
    );
  });
});
