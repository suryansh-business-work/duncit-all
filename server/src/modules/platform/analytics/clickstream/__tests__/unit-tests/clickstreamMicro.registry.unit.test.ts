import { FEATURE_BY_KEY } from '../../clickstream.features';
import { EVENT_REGISTRY, dataClassOf, isLegacyEvent, registeredEvent } from '../../clickstream.registry';
import { microDocument, type MicroInput } from '../../ingest/clickstreamMicro';

describe('microDocument', () => {
  it('keeps only the fields that are present, zero included', () => {
    const doc = microDocument({ x: 0.5, y: 1.25, scroll_depth: 0, layout_version: '', entity_id: null, campaign_id: undefined }, { network: false });
    expect(doc).toEqual({ x: 0.5, y: 1.25, scroll_depth: 0 });
  });

  it('ignores anything that is not a micro field', () => {
    const event = { event_name: 'element_tap', session_id: 's1', x: 0.1 } as MicroInput;
    expect(microDocument(event, { network: false })).toEqual({ x: 0.1 });
  });

  it('redacts the error message like every other text', () => {
    const doc = microDocument({ error_message: 'Card 4111111111111111 refused for priya@example.com', error_code: 'PAY_42' }, { network: false });
    expect(doc).toEqual({ error_message: 'Card # refused for [email]', error_code: 'PAY_42' });
  });

  it('stores the network type only while the Network Metadata switch is on', () => {
    expect(microDocument({ network_type: 'wifi', x: 0.2 }, { network: true })).toEqual({ network_type: 'wifi', x: 0.2 });
    expect(microDocument({ network_type: 'wifi', x: 0.2 }, { network: false })).toEqual({ x: 0.2 });
  });

  it('answers null when nothing is left, so a plain event carries no micro', () => {
    expect(microDocument({}, { network: true })).toBeNull();
    expect(microDocument({ network_type: 'cellular' }, { network: false })).toBeNull();
  });
});

describe('the event registry', () => {
  it('keeps the legacy names BASIC (395 days) whatever their registry class', () => {
    for (const name of ['app_open', 'app_background', 'app_foreground', 'screen_view', 'element_click', 'element_impression', 'search_performed']) {
      expect(dataClassOf(name)).toBe('BASIC');
      expect(isLegacyEvent(name)).toBe(true);
    }
  });

  it.each([
    ['element_tap', 'RAW'],
    ['scroll_ended', 'RAW'],
    ['screen_load', 'PERFORMANCE'],
    ['app_crash', 'ERROR'],
    ['network_failure', 'ERROR'],
  ])('classes %s as %s', (name, dataClass) => {
    expect(dataClassOf(name)).toBe(dataClass);
    expect(isLegacyEvent(name)).toBe(false);
  });

  it('stores an unlisted name as a normal-priority RAW business event', () => {
    expect(registeredEvent('brand_new_thing')).toMatchObject({ name: 'brand_new_thing', category: 'BUSINESS', feature: 'business', priority: 'NORMAL', dataClass: 'RAW' });
    expect(dataClassOf('brand_new_thing')).toBe('RAW');
  });

  it('lists every name once, each governed by a switch that exists', () => {
    const names = EVENT_REGISTRY.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    for (const entry of EVENT_REGISTRY) expect(FEATURE_BY_KEY.has(entry.feature)).toBe(true);
  });
});
