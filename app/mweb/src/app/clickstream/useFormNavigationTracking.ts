import { useEffect, useRef } from 'react';
import { CLICKSTREAM_EVENTS, createFrustrationDetector, type ClickstreamMicro } from '@duncit/user-core';
import { productTracker } from '../productAnalytics';
import { clickstreamGate } from './gate';

/**
 * Form metadata and navigation signals for mWeb.
 *
 * Forms (only while Form Metadata Tracking is on — off by default): which form
 * started, which field got and lost focus and whether it was filled, which
 * field failed validation, submitted, abandoned. Never a value, never a key
 * press: a field is named by its test id, name or id, nothing it holds.
 *
 * Navigation: back presses (excessive ones flagged), going back and forth
 * between the same screens, and the campaign or deep link a visit arrived by.
 */

const FIELD = 'input, textarea, select';
const fieldName = (field: Element) => field.getAttribute('data-testid') || field.getAttribute('name') || field.id || field.tagName.toLowerCase();
const formName = (form: Element | null) => form?.getAttribute('data-testid') || form?.getAttribute('name') || form?.id || 'form';
const isFilled = (field: Element) => field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement ? field.value.length > 0 : false;

export function useFormTracking(path: string) {
  useEffect(() => {
    if (!clickstreamGate.feature('form_metadata')) return undefined;
    const tracker = productTracker();
    const started = new Set<string>();
    const submitted = new Set<string>();
    const frustration = createFrustrationDetector();
    const onFocus = (event: FocusEvent) => {
      const field = event.target instanceof Element && event.target.matches(FIELD) ? event.target : null;
      if (!field) return;
      const form = formName(field.closest('form'));
      if (!started.has(form)) {
        started.add(form);
        tracker.track(CLICKSTREAM_EVENTS.formStarted, { element: { id: form, type: 'form' } });
      }
      tracker.track(CLICKSTREAM_EVENTS.fieldFocused, { element: { id: fieldName(field), type: 'field' }, properties: { form } });
    };
    const onBlur = (event: FocusEvent) => {
      const field = event.target instanceof Element && event.target.matches(FIELD) ? event.target : null;
      if (field) tracker.track(CLICKSTREAM_EVENTS.fieldBlurred, { element: { id: fieldName(field), type: 'field' }, properties: { filled: isFilled(field) } });
    };
    const onInvalid = (event: Event) => {
      const field = event.target instanceof Element ? event.target : null;
      if (!field) return;
      const name = fieldName(field);
      tracker.track(CLICKSTREAM_EVENTS.validationFailed, { element: { id: name, type: 'field' } });
      const signal = frustration.validationFailed(name);
      if (signal) tracker.track(signal, { element: { id: name, type: 'field' } });
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = formName(event.target instanceof Element ? event.target : null);
      submitted.add(form);
      frustration.resetForm();
      tracker.track(CLICKSTREAM_EVENTS.formSubmitted, { element: { id: form, type: 'form' } });
    };
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('focusout', onBlur, true);
    document.addEventListener('invalid', onInvalid, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('focusout', onBlur, true);
      document.removeEventListener('invalid', onInvalid, true);
      document.removeEventListener('submit', onSubmit, true);
      // Leaving the page with a started form that was never submitted.
      started.forEach((form) => {
        if (!submitted.has(form)) tracker.track(CLICKSTREAM_EVENTS.formAbandoned, { element: { id: form, type: 'form' } });
      });
    };
  }, [path]);
}

/** The campaign a visit arrived by, from the address it landed on. Values are kept short; the server redacts again. */
export function arrivalOf(search: string, referrer: string): ClickstreamMicro | null {
  const params = new URLSearchParams(search);
  const pick = (key: string) => params.get(key)?.slice(0, 80) || undefined;
  const found = { utm_source: pick('utm_source'), utm_medium: pick('utm_medium'), utm_campaign: pick('utm_campaign'), campaign_id: pick('campaign') ?? pick('cid') };
  const micro: ClickstreamMicro = {};
  for (const [key, value] of Object.entries(found) as [keyof typeof found, string | undefined][]) if (value) micro[key] = value;
  const fromCampaign = Object.keys(micro).length > 0;
  let external = false;
  try {
    external = Boolean(referrer) && new URL(referrer).host !== globalThis.location.host;
  } catch {
    external = false;
  }
  if (!fromCampaign && !external) return null;
  return { ...micro, nav_source: fromCampaign ? 'campaign' : 'referral' };
}

export function useNavigationTracking(screen: string) {
  useEffect(() => {
    const arrival = arrivalOf(globalThis.location.search, document.referrer);
    if (!arrival) return;
    const tracker = productTracker();
    tracker.track(CLICKSTREAM_EVENTS.deepLinkOpened, { micro: arrival });
    if (arrival.nav_source === 'campaign') tracker.track(CLICKSTREAM_EVENTS.campaignOpened, { micro: arrival });
  }, []);

  useEffect(() => {
    const frustration = createFrustrationDetector();
    const onBack = () => {
      const tracker = productTracker();
      tracker.track(CLICKSTREAM_EVENTS.backPressed);
      const signal = frustration.back();
      if (signal) tracker.track(signal);
    };
    globalThis.window.addEventListener('popstate', onBack);
    return () => globalThis.window.removeEventListener('popstate', onBack);
  }, []);

  // One detector per mounted app, kept across renders.
  const screens = useRef(createFrustrationDetector());
  useEffect(() => {
    const signal = screens.current.screen(screen);
    if (signal) productTracker().track(signal);
  }, [screen]);
}
