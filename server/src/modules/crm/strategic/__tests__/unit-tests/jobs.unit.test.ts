import { configOf } from '../fixtures.upper';
import { Types } from 'mongoose';
import { anchorIds, jobView, minutesLeft } from '../../strategic.jobs';
import type { StrategicJobDoc } from '../../strategic.model';

const id = () => String(new Types.ObjectId());
const STARTED = new Date('2026-12-18T10:00:00.000Z');

function job(over: Record<string, unknown> = {}): StrategicJobDoc {
  return {
    _id: new Types.ObjectId(),
    anchor_id: id(),
    anchor_type: 'VENUE',
    anchor_name: 'The Barn',
    config: configOf(),
    status: 'RUNNING',
    phase: 'LOCATE',
    cursor: 0,
    tasks: [],
    queue: [],
    stats: { searches: 0 },
    notes: [],
    error_message: '',
    retries: 0,
    requested_by: { id: id(), name: 'Asha Rao' },
    schedule_id: null,
    finished_at: null,
    created_at: STARTED,
    updated_at: STARTED,
    ...over,
  } as unknown as StrategicJobDoc;
}

describe('anchorIds', () => {
  it('counts a record picked twice once', () => {
    const one = id();
    expect(anchorIds([one, one])).toEqual([one]);
  });

  it('refuses none, more than ten, and anything that is not an id', () => {
    expect(() => anchorIds([])).toThrow('Pick at least one host, venue or community to research around.');
    expect(anchorIds(Array.from({ length: 10 }, id))).toHaveLength(10);
    expect(() => anchorIds(Array.from({ length: 11 }, id))).toThrow('Research at most 10 at a time.');
    expect(() => anchorIds([id(), 'the-barn'])).toThrow('One of the selected records could not be identified.');
  });
});

describe('minutesLeft', () => {
  const tenMinutesIn = STARTED.getTime() + 10 * 60_000;

  it('goes by the pace so far', () => {
    expect(minutesLeft({ status: 'RUNNING', created_at: STARTED }, 50, tenMinutesIn)).toBe(10);
    expect(minutesLeft({ status: 'RUNNING', created_at: STARTED }, 20, tenMinutesIn)).toBe(40);
  });

  it('says nothing before there is a pace, or once the research has ended', () => {
    expect(minutesLeft({ status: 'RUNNING', created_at: STARTED }, 4, tenMinutesIn)).toBeNull();
    expect(minutesLeft({ status: 'COMPLETED', created_at: STARTED }, 100, tenMinutesIn)).toBeNull();
  });

  it('never promises less than a minute', () => {
    expect(minutesLeft({ status: 'RUNNING', created_at: STARTED }, 99, STARTED.getTime() + 1000)).toBe(1);
  });
});

describe('jobView', () => {
  it('shows a running research with no AI spend yet', () => {
    expect(jobView(job())).toMatchObject({ status: 'RUNNING', phase: 'LOCATE', progress: 0, minutes_left: null, only_entity_id: null, requested_by: 'Asha Rao', scheduled: false, ai_tokens: 0, ai_cost_usd: 0, finished_at: null });
  });

  it('shows a finished, scheduled refresh of one result with its notes and cost', () => {
    const target = id();
    const view = jobView(
      job({
        status: 'COMPLETED',
        phase: 'DONE',
        config: { ...configOf(), only_entity_id: target },
        notes: [{ source: 'SEARCH', message: 'No key', at: new Date('2026-12-18T10:01:00.000Z') }],
        schedule_id: id(),
        requested_by: null,
        finished_at: new Date('2026-12-18T10:05:00.000Z'),
      }),
      { tokens: 1200, cost_usd: 0.02 }
    );
    expect(view).toMatchObject({
      progress: 100,
      only_entity_id: target,
      notes: [{ source: 'SEARCH', message: 'No key', at: '2026-12-18T10:01:00.000Z' }],
      requested_by: '',
      scheduled: true,
      ai_tokens: 1200,
      ai_cost_usd: 0.02,
      finished_at: '2026-12-18T10:05:00.000Z',
    });
  });
});
