import { describe, expect, it } from 'vitest';
import demoModule from '../src/demos/tutorial-form';

/** The "What a save sends" demo the Tech portal's Package Documentation runs over the shared Learning schema. */

const demo = demoModule.demos.find((entry) => entry.id === 'schema');
type Mock = Record<string, unknown>;
const run = (mock: Mock) => (demo?.compute as (m: Mock) => Record<string, unknown>)(mock);

describe('tutorial-form schema demo', () => {
  it('builds the createTutorial input with each app page once', () => {
    expect(run(demo?.mock as Mock)).toEqual({
      input: expect.objectContaining({
        title: 'Add your first space',
        topic: 'joining',
        video_url: 'https://ik.imagekit.io/duncit/learnings/space.mp4',
        duration_sec: 95,
        apps: ['venue', 'duncit'],
      }),
    });
  });

  it('lists what is refused when the title is empty', () => {
    expect(run({ ...(demo?.mock as Mock), title: '' })).toEqual({ refused: ['title: support.tutorials.errTitle'] });
  });
});
