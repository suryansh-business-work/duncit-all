/**
 * Create Pod's screens: which ones a pod walks, which stored step each belongs
 * to, what each validates and where a failing field sends the host.
 */
import { describe, expect, it } from 'vitest';

import {
  CREATE_POD_SCREENS,
  CREATE_POD_SCREEN_FIELDS,
  CREATE_POD_SCREEN_STEP,
  createPodFirstScreen,
  createPodScreenCopy,
  createPodScreenFields,
  createPodScreenForField,
  createPodScreens,
  createPodStepFill,
  soleOf,
} from '../src/create-pod-screens';
import { CREATE_POD_STEP_COUNT } from '../src/create-pod-steps';

const WHY = ['free_reason', 'free_details', 'free_accepted'];

describe('createPodScreens', () => {
  it('walks all eight screens when the pod sends an offer, and drops only Offer when it does not', () => {
    expect(createPodScreens(true)).toEqual(CREATE_POD_SCREENS);
    expect(createPodScreens(false)).toEqual(['category', 'place', 'venue', 'time', 'ticket', 'page', 'review']);
  });

  it('keeps the screens in step order and covers every stored step in both walks', () => {
    for (const walk of [createPodScreens(true), createPodScreens(false)]) {
      const steps = walk.map((screen) => CREATE_POD_SCREEN_STEP[screen]);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
      expect(new Set(steps).size).toBe(CREATE_POD_STEP_COUNT);
    }
  });

  it('puts each field on one screen only', () => {
    const fields = CREATE_POD_SCREENS.flatMap((screen) => [...CREATE_POD_SCREEN_FIELDS[screen]]);
    expect(new Set(fields).size).toBe(fields.length);
  });
});

describe('createPodFirstScreen', () => {
  it('opens a stored step on its first screen', () => {
    expect(createPodFirstScreen(0, true)).toBe('category');
    expect(createPodFirstScreen(1, true)).toBe('place');
    expect(createPodFirstScreen(2, true)).toBe('offer');
    expect(createPodFirstScreen(2, false)).toBe('ticket');
    expect(createPodFirstScreen(3, false)).toBe('page');
  });

  it('holds a step outside the four to the nearest one', () => {
    expect(createPodFirstScreen(undefined, true)).toBe('category');
    expect(createPodFirstScreen(9, true)).toBe('page');
  });
});

describe('createPodStepFill', () => {
  it('fills a step segment screen by screen', () => {
    expect(createPodStepFill('category', true)).toBe(1);
    expect(createPodStepFill('place', true)).toBeCloseTo(1 / 3);
    expect(createPodStepFill('time', true)).toBe(1);
    expect(createPodStepFill('offer', true)).toBe(0.5);
    expect(createPodStepFill('ticket', false)).toBe(1);
  });
});

describe('createPodScreenFields', () => {
  it('asks why a venue is free on Offer only', () => {
    const free = { venue: true, pod: true };
    expect(createPodScreenFields('offer', free)).toEqual([...CREATE_POD_SCREEN_FIELDS.offer, ...WHY]);
    expect(createPodScreenFields('ticket', free)).toEqual([...CREATE_POD_SCREEN_FIELDS.ticket]);
  });

  it('asks why a pod is free under its ticket when its venue is not', () => {
    const free = { venue: false, pod: true };
    expect(createPodScreenFields('ticket', free)).toEqual([...CREATE_POD_SCREEN_FIELDS.ticket, ...WHY]);
    expect(createPodScreenFields('offer', free)).toEqual([...CREATE_POD_SCREEN_FIELDS.offer]);
    expect(createPodScreenFields('page', { venue: false, pod: false })).toEqual([...CREATE_POD_SCREEN_FIELDS.page]);
  });
});

describe('createPodScreenForField', () => {
  it('names the screen a field is drawn on, else the first', () => {
    expect(createPodScreenForField('club_id')).toBe('place');
    expect(createPodScreenForField('venue_slot_id')).toBe('time');
    expect(createPodScreenForField('pod_title')).toBe('page');
    expect(createPodScreenForField('agreed_to_terms')).toBe('review');
    expect(createPodScreenForField('something_new')).toBe('category');
  });

  it('sends the free reason to the screen that asks it', () => {
    expect(createPodScreenForField('free_reason', true)).toBe('offer');
    expect(createPodScreenForField('free_accepted')).toBe('ticket');
  });
});

describe('soleOf', () => {
  it('answers a list of one, and nothing for none or several', () => {
    expect(soleOf(['a'])).toBe('a');
    expect(soleOf([])).toBeNull();
    expect(soleOf(['a', 'b'])).toBeNull();
  });
});

describe('createPodScreenCopy', () => {
  it('names each screen from its own keys', () => {
    expect(createPodScreenCopy('ticket', 'PHYSICAL')).toEqual({
      name: 'mweb.createPod.screen.ticket.name',
      title: 'mweb.createPod.screen.ticket.title',
      hint: 'mweb.createPod.screen.ticket.hint',
    });
  });

  it('calls a virtual pod’s venue screen its meeting', () => {
    expect(createPodScreenCopy('venue', 'VIRTUAL')).toEqual({
      name: 'mweb.createPod.screen.venue.nameVirtual',
      title: 'mweb.createPod.screen.venue.titleVirtual',
      hint: 'mweb.createPod.screen.venue.hintVirtual',
    });
  });

  it('drops the area from a virtual pod’s club hint only', () => {
    expect(createPodScreenCopy('place', 'VIRTUAL')).toEqual({
      name: 'mweb.createPod.screen.place.name',
      title: 'mweb.createPod.screen.place.title',
      hint: 'mweb.createPod.screen.place.hintVirtual',
    });
    expect(createPodScreenCopy('place', null).hint).toBe('mweb.createPod.screen.place.hint');
  });

  it('asks for the host’s own venue on the venue screen of an in-person pod only', () => {
    expect(createPodScreenCopy('venue', 'PHYSICAL', true)).toEqual({
      name: 'mweb.createPod.screen.venue.name',
      title: 'mweb.createPod.screen.venue.titleOwn',
      hint: 'mweb.createPod.screen.venue.hintOwn',
    });
    expect(createPodScreenCopy('venue', 'VIRTUAL', true).title).toBe('mweb.createPod.screen.venue.titleVirtual');
    expect(createPodScreenCopy('time', 'PHYSICAL', true).title).toBe('mweb.createPod.screen.time.title');
  });
});
