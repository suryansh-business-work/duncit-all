import { LOGS_TABLE, logsSql, sqlString, summarySql, whereClause, type LogFilter } from '../../signoz.sql';

// 2026-12-02T10:00:00Z → 11:00:00Z
const FROM = 1_796_205_600_000;
const TO = FROM + 60 * 60 * 1000;
const RANGE: LogFilter = { fromMs: FROM, toMs: TO };

describe('sqlString', () => {
  it('quotes plain text', () => {
    expect(sqlString('PaymentService')).toBe("'PaymentService'");
  });

  it('escapes quotes and backslashes so a value cannot end the literal', () => {
    expect(sqlString(String.raw`x' OR 1=1 --\ `)).toBe(String.raw`'x\' OR 1=1 --\\ '`);
  });

  it('escapes braces, which SigNoz would otherwise read as a template action', () => {
    expect(sqlString('{{.start_timestamp_nano}}')).toBe(String.raw`'\x7B\x7B.start_timestamp_nano\x7D\x7D'`);
  });
});

describe('whereClause', () => {
  it('starts with the bucket and timestamp range, widened by one bucket at the start', () => {
    const where = whereClause(RANGE);
    expect(where).toBe(
      `WHERE ts_bucket_start BETWEEN ${FROM / 1000 - 1800} AND ${TO / 1000} AND timestamp BETWEEN ${FROM}000000 AND ${TO}999999`,
    );
  });

  it('rounds a range that does not fall on whole seconds outward', () => {
    expect(whereClause({ fromMs: FROM + 400, toMs: TO + 400 })).toContain(
      `ts_bucket_start BETWEEN ${FROM / 1000 - 1800} AND ${TO / 1000 + 1}`,
    );
  });

  it('adds one condition per filter, every text value quoted', () => {
    const where = whereClause({
      ...RANGE,
      level: 'ERROR',
      environment: 'staging',
      surface: 'crm',
      search: "can't pay",
      page: 'Leads',
      component: 'Table',
      userId: 'u1',
    });
    expect(where).toContain("severity_text = 'ERROR'");
    expect(where).toContain(") = 'staging'");
    expect(where).toContain(
      "(attributes_string['app'] = 'crm' OR (attributes_string['app'] = 'portal' AND attributes_string['portal'] = 'crm'))",
    );
    expect(where).toContain(String.raw`positionCaseInsensitiveUTF8(body, 'can\'t pay') > 0`);
    expect(where).toContain(String.raw`positionCaseInsensitiveUTF8(attributes_string['error.message'], 'can\'t pay') > 0`);
    expect(where).toContain("attributes_string['page'] = 'Leads'");
    expect(where).toContain("attributes_string['component'] = 'Table'");
    expect(where).toContain("attributes_string['user.id'] = 'u1'");
  });

  it('counts console-bridged records (no app attribute) as the server', () => {
    expect(whereClause({ ...RANGE, surface: 'server' })).toContain(
      "(attributes_string['app'] = '' AND resources_string['service.name'] IN ('duncit-server', 'duncit-server-staging'))",
    );
    expect(whereClause({ ...RANGE, surface: 'mWeb' })).not.toContain('service.name');
  });

  it('leaves out every filter that is not set', () => {
    const where = whereClause(RANGE);
    for (const word of ['severity_text', 'positionCaseInsensitive', "['page']", "['user.id']", "['portal']"]) {
      expect(where).not.toContain(word);
    }
  });
});

describe('logsSql', () => {
  it('reads newest first and one row past the limit, at the offset', () => {
    const sql = logsSql(RANGE, 50, 100);
    expect(sql).toContain(`FROM ${LOGS_TABLE} WHERE`);
    expect(sql.endsWith('ORDER BY timestamp DESC LIMIT 51 OFFSET 100')).toBe(true);
  });

  it('selects every column the service maps, with the data.* attributes as one map', () => {
    const sql = logsSql(RANGE, 1, 0);
    for (const column of ['time_ms', 'level', 'environment', 'app', 'portal', 'platform', 'os', 'page', 'component', 'message',
      'error_name', 'error_stack', 'url', 'user_id', 'app_version', 'service', 'data']) {
      expect(sql).toContain(` AS ${column}`);
    }
    expect(sql).toContain("mapFilter((k, v) -> startsWith(k, 'data.'), attributes_string) AS data");
  });
});

describe('summarySql', () => {
  it('builds the five summary queries over the same filter', () => {
    const queries = summarySql({ ...RANGE, level: 'WARN' });
    expect(Object.keys(queries)).toEqual(['totals', 'surfaces', 'environments', 'messages', 'locations']);
    for (const sql of Object.values(queries)) {
      expect(sql).toContain(`FROM ${LOGS_TABLE} WHERE`);
      expect(sql).toContain("severity_text = 'WARN'");
    }
    expect(queries.totals).toContain('AS people');
    expect(queries.surfaces).toContain('GROUP BY key');
    expect(queries.messages).toContain('AS last_seen_ms');
    expect(queries.messages).toContain('LIMIT 25');
    expect(queries.locations).toContain('GROUP BY page, component');
  });
});
