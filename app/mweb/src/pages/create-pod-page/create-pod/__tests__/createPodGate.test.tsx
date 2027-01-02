import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { firstScreenWithError, showFirstError } from '../CreatePodStepper/useStepGate';
import { StepperNotice } from '../StepBlockedNotice';
import { MIN_POD_DURATION_MINUTES, makeCreatePodSchema } from '../create-pod.form';
import { refinePodWindow } from '../create-pod.refine';
import { blankCreatePodForm } from '../create-pod.types';
import { fallbackT } from '../../../../i18n/fallback';

const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);

/** The window rule on its own, read back as `path: message` pairs. */
function windowIssues(
  values: { pod_mode: string; pod_date_time: Date | null; pod_end_date_time: Date | null },
  minAdvance: { days: number; startMs: number } | null = null,
) {
  const schema = z.any().superRefine((v, ctx) => refinePodWindow(v, ctx, fallbackT, minAdvance));
  const result = schema.safeParse(values);
  return (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
}

describe('refinePodWindow', () => {
  it('passes a future pod with an end at least the minimum length after its start', () => {
    expect(windowIssues({ pod_mode: 'VIRTUAL', pod_date_time: inHours(48), pod_end_date_time: inHours(50) })).toEqual([]);
  });

  it('asks a virtual pod for its end and any pod for its start, and stops there without a start', () => {
    expect(windowIssues({ pod_mode: 'VIRTUAL', pod_date_time: null, pod_end_date_time: null })).toEqual([
      `pod_end_date_time: ${fallbackT('mweb.createPod.validation.endRequiredVirtual')}`,
      `pod_date_time: ${fallbackT('mweb.createPod.validation.startRequired')}`,
    ]);
    // A physical pod's end is optional.
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: inHours(24), pod_end_date_time: null })).toEqual([]);
  });

  it('refuses a start in the past, then one inside the Minimum Advance Days', () => {
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: inHours(-1), pod_end_date_time: null })).toEqual([
      `pod_date_time: ${fallbackT('mweb.createPod.validation.startFuture')}`,
    ]);
    const minAdvance = { days: 3, startMs: Date.now() + 72 * HOUR };
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: inHours(24), pod_end_date_time: null }, minAdvance)).toEqual([
      `pod_date_time: ${fallbackT('mweb.createPod.validation.startTooSoon', { count: 3 })}`,
    ]);
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: inHours(80), pod_end_date_time: null }, minAdvance)).toEqual([]);
  });

  it('wants the end after the start, and the pod at least the minimum length', () => {
    const start = inHours(24);
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: start, pod_end_date_time: start })).toEqual([
      `pod_end_date_time: ${fallbackT('mweb.createPod.validation.endAfterStart')}`,
    ]);
    const tooShort = new Date(start.getTime() + (MIN_POD_DURATION_MINUTES - 1) * 60_000);
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: start, pod_end_date_time: tooShort })).toEqual([
      `pod_end_date_time: ${fallbackT('mweb.createPod.validation.endMinDuration')}`,
    ]);
    const justEnough = new Date(start.getTime() + MIN_POD_DURATION_MINUTES * 60_000);
    expect(windowIssues({ pod_mode: 'PHYSICAL', pod_date_time: start, pod_end_date_time: justEnough })).toEqual([]);
  });
});

describe('makeCreatePodSchema with no start picked', () => {
  it('still reports the missing venue — a blank date no longer hides the step\'s other errors', () => {
    const result = makeCreatePodSchema().safeParse({ ...blankCreatePodForm, pod_mode: 'PHYSICAL', pod_date_time: null });
    const paths = (result.error?.issues ?? []).map((issue) => issue.path[0]);
    expect(paths).toContain('venue_id');
    expect(paths).toContain('pod_date_time');
  });
});

describe('firstScreenWithError', () => {
  it('names the earliest screen holding an error, else the fallback', () => {
    expect(firstScreenWithError({ pod_title: { type: 'x' }, club_id: { type: 'x' } }, 'review')).toBe('place');
    expect(firstScreenWithError({ host_category_key: { type: 'x' } }, 'review')).toBe('category');
    expect(firstScreenWithError({}, 'ticket')).toBe('ticket');
  });

  it('sends a free justification to the offer under a free venue, else to the ticket', () => {
    expect(firstScreenWithError({ free_reason: { type: 'x' } }, 'review', true)).toBe('offer');
    expect(firstScreenWithError({ free_reason: { type: 'x' } }, 'review')).toBe('ticket');
  });
});

describe('showFirstError', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  const behaviours: Array<ScrollBehavior | undefined> = [];
  function page(html: string) {
    document.body.innerHTML = `<div data-testid="create-pod-stepper">${html}</div><input aria-invalid="true" id="outside" />`;
    const scrolled: Element[] = [];
    behaviours.length = 0;
    Element.prototype.scrollIntoView = vi.fn(function (this: Element, options?: boolean | ScrollIntoViewOptions) {
      scrolled.push(this);
      behaviours.push(typeof options === 'object' ? options.behavior : undefined);
    });
    return scrolled;
  }

  it('glides there, or jumps for a reader who asked the device for less motion', () => {
    page('<input id="bad" aria-invalid="true" />');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    showFirstError();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    showFirstError();
    // A browser with no media queries at all glides too.
    vi.stubGlobal('matchMedia', undefined);
    showFirstError();
    expect(behaviours).toEqual(['auto', 'smooth', 'smooth']);
  });

  it('still scrolls to an error line that has no control to focus', () => {
    const scrolled = page('<p class="Mui-error" id="note">Pick one</p>');
    expect(showFirstError()).toBe(true);
    expect(scrolled.map((el) => el.id)).toEqual(['note']);
    expect(document.activeElement).toBe(document.body);
  });

  it('scrolls to the first invalid field in the stepper and focuses it', () => {
    const scrolled = page('<input id="ok" /><input id="bad" aria-invalid="true" /><input id="later" aria-invalid="true" />');
    expect(showFirstError()).toBe(true);
    expect(scrolled.map((el) => el.id)).toEqual(['bad']);
    expect(document.activeElement?.id).toBe('bad');
  });

  it('focuses the control inside an errored MUI field or group rather than its wrapper', () => {
    page('<div class="MuiFormControl-root"><label class="Mui-error">Club</label><input id="club" /></div>');
    expect(showFirstError()).toBe(true);
    expect(document.activeElement?.id).toBe('club');
  });

  it('does nothing when no field in the stepper is drawing an error', () => {
    const scrolled = page('<input id="ok" />');
    expect(showFirstError()).toBe(false);
    expect(scrolled).toEqual([]);
  });
});

describe('StepperNotice', () => {
  const base = { count: 0, signal: 0, onShow: vi.fn(), publishBlocked: false, priceStepName: 'Money', onFixPrice: vi.fn() };

  it('shows nothing while the step is not blocked and Create Pod is not held', () => {
    const { container } = render(<StepperNotice {...base} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('counts the details a blocked step waits on and shows the first', () => {
    const onShow = vi.fn();
    render(<StepperNotice {...base} count={2} signal={1} onShow={onShow} publishBlocked />);
    // The blocked step wins over the price notice.
    expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('mweb.createPod.stepBlocked', { count: 2 }));
    expect(screen.queryByTestId('create-pod-publish-blocked')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('mweb.createPod.stepBlockedShow') }));
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it('says why Create Pod is held and takes the host to the price', () => {
    const onFixPrice = vi.fn();
    render(<StepperNotice {...base} publishBlocked onFixPrice={onFixPrice} />);
    expect(screen.getByTestId('create-pod-publish-blocked')).toHaveTextContent(fallbackT('mweb.createPod.publishBlocked'));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('mweb.createPod.stepGoBack', { vars: { step: 'Money' } }) }));
    expect(onFixPrice).toHaveBeenCalledTimes(1);
  });
});
