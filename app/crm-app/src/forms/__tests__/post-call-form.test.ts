import { NOTE_BODY_MAX } from '@/forms/note';
import { makePostCallSchema, statusAfterCall, type LeadStatusState } from '@/forms/post-call';

const t = (key: string) => key;
const stage = (name: string, outcome = 'OPEN', allowed = true) => ({ name, outcome, allowed });
const state = (lead_status: string, stages = PIPELINE): LeadStatusState =>
  ({ lead_status, stages }) as unknown as LeadStatusState;
const PIPELINE = [
  stage('New'),
  stage('Contacted'),
  stage('Follow-up'),
  stage('Won', 'WON'),
  stage('Lost', 'LOST'),
];

describe('statusAfterCall', () => {
  it('moves a lead still in its first stage to the next open stage (Contacted)', () => {
    expect(statusAfterCall(state('New'))).toBe('Contacted');
    expect(statusAfterCall(state(' new '))).toBe('Contacted');
  });

  it('keeps a lead further along where it is, so a call never moves it back', () => {
    expect(statusAfterCall(state('Follow-up'))).toBe('Follow-up');
    expect(statusAfterCall(state('won'))).toBe('Won');
  });

  it('treats a status that left the list like a new lead', () => {
    expect(statusAfterCall(state('Archived'))).toBe('Contacted');
  });

  it('never suggests Won: with no second open stage it stays in the first', () => {
    expect(statusAfterCall(state('New', [stage('New'), stage('Won', 'WON')]))).toBe('New');
  });

  it('suggests nothing for a pipeline it could not read', () => {
    expect(statusAfterCall(state('New', []))).toBe('');
  });
});

describe('makePostCallSchema', () => {
  const schema = makePostCallSchema(t as never);

  it('takes an empty note, and trims a written one', () => {
    expect(schema.parse({ lead_status: 'Contacted', note: '' })).toEqual({
      lead_status: 'Contacted',
      note: '',
    });
    expect(schema.parse({ lead_status: '', note: '  Will visit Friday ' }).note).toBe(
      'Will visit Friday',
    );
  });

  it('refuses a note longer than Add note takes', () => {
    const result = schema.safeParse({ lead_status: 'New', note: 'x'.repeat(NOTE_BODY_MAX + 1) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('crmApp.note.tooLong');
    expect(schema.safeParse({ lead_status: 'New', note: 'x'.repeat(NOTE_BODY_MAX) }).success).toBe(
      true,
    );
  });
});
