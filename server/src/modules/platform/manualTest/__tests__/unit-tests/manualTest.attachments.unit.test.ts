import { Types } from 'mongoose';
import { caseCreateSchema, caseUpdateSchema } from '../../manualTest.validator';
import { MANUAL_TEST_LIMITS as L } from '../../manualTest.constants';
import { casePub, type CaseRecord } from '../../manualTest.pub';
import { caseSet } from '../../manualTestCase.rules';

/**
 * Pictures and videos uploaded to a case: what the validator lets in, what an
 * update writes, and what the case page reads back.
 */

const IMAGE = 'https://ik.imagekit.io/duncit/tests/manual/login-error.png';
const VIDEO = 'https://ik.imagekit.io/duncit/tests/manual/checkout-bug.mp4';

const issues = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  (result.error?.issues ?? []).map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

describe('attachments validation', () => {
  it('accepts http and https links on create and on update', () => {
    const attachments = [IMAGE, VIDEO, 'http://localhost:9000/tests/manual/clip.webm'];
    expect(caseCreateSchema.safeParse({ title: 'Login fails', attachments }).success).toBe(true);
    expect(caseUpdateSchema.safeParse({ attachments }).success).toBe(true);
  });

  it('trims each link', () => {
    expect(caseUpdateSchema.parse({ attachments: [`  ${IMAGE}  `] }).attachments).toEqual([IMAGE]);
  });

  it('leaves attachments alone when omitted, and clears them with null or []', () => {
    expect(caseUpdateSchema.parse({ title: 'Renamed case' }).attachments).toBeUndefined();
    expect(caseUpdateSchema.parse({ attachments: null }).attachments).toBeNull();
    expect(caseUpdateSchema.parse({ attachments: [] }).attachments).toEqual([]);
  });

  it.each([
    ['a script link', 'javascript:alert(1)'],
    ['a data link', 'data:text/html;base64,PHNjcmlwdD4='],
    ['a file link', 'file:///etc/passwd'],
    ['plain text', 'not a link'],
    ['an empty string', ''],
    ['a bare host', 'ik.imagekit.io/x.png'],
  ])('refuses %s', (_label, value) => {
    const result = caseUpdateSchema.safeParse({ attachments: [value] });
    expect(result.success).toBe(false);
    expect(issues(result).every((issue) => issue.path === 'attachments.0')).toBe(true);
  });

  it('names the reason for a link that is not http(s)', () => {
    expect(issues(caseUpdateSchema.safeParse({ attachments: ['ftp://host/x.mp4'] }))).toEqual([
      { path: 'attachments.0', message: 'An attachment must be a valid http or https link' },
    ]);
  });

  it('allows exactly the maximum number of files and refuses one more', () => {
    const files = (count: number) => Array.from({ length: count }, (_, i) => `${IMAGE}?v=${i}`);
    expect(caseUpdateSchema.safeParse({ attachments: files(L.attachmentsMax) }).success).toBe(true);
    expect(caseUpdateSchema.safeParse({ attachments: files(L.attachmentsMax + 1) }).success).toBe(false);
  });

  it('refuses a link longer than the limit and accepts one at it', () => {
    const base = 'https://ik.imagekit.io/';
    const atLimit = `${base}${'a'.repeat(L.attachmentUrlMax - base.length)}`;
    expect(atLimit).toHaveLength(L.attachmentUrlMax);
    expect(caseUpdateSchema.safeParse({ attachments: [atLimit] }).success).toBe(true);
    expect(caseUpdateSchema.safeParse({ attachments: [`${atLimit}a`] }).success).toBe(false);
  });
});

describe('caseSet — attachments', () => {
  it('writes the list as given, each file once and in the order added', () => {
    expect(caseSet({ attachments: [IMAGE, VIDEO, IMAGE] }).attachments).toEqual([IMAGE, VIDEO]);
  });

  it('clears the list for null and for []', () => {
    expect(caseSet({ attachments: null }).attachments).toEqual([]);
    expect(caseSet({ attachments: [] }).attachments).toEqual([]);
  });

  it('does not touch the stored list when the input leaves it out', () => {
    expect(caseSet({ title: 'Only the title' })).not.toHaveProperty('attachments');
  });
});

describe('casePub — attachments', () => {
  const record = (attachments?: string[]): CaseRecord =>
    ({
      _id: new Types.ObjectId(),
      number: 12,
      key: 'QA-12',
      title: 'Checkout total is wrong',
      type: 'BUG',
      priority: 'HIGH',
      rank: 'm',
      labels: [],
      surface: '',
      environment: 'STAGING',
      due_date: null,
      column_id: new Types.ObjectId(),
      assignee_id: null,
      reporter_id: null,
      e2e_flow_id: null,
      e2e_sub_flow_id: null,
      description: '',
      preconditions: '',
      expected_result: '',
      actual_result: '',
      steps: [],
      attachments,
      estimate_minutes: null,
      executed_at: null,
      created_at: new Date('2026-12-20T10:00:00Z'),
      updated_at: new Date('2026-12-21T10:00:00Z'),
    }) as unknown as CaseRecord;
  const noFlow = { flow: null, sub_flow: null };

  it('returns the stored links in order', () => {
    expect(casePub(record([IMAGE, VIDEO]), new Map(), null, noFlow).attachments).toEqual([IMAGE, VIDEO]);
  });

  it('returns an empty list for a case saved before attachments existed', () => {
    expect(casePub(record(undefined), new Map(), null, noFlow).attachments).toEqual([]);
  });
});
