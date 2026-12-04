import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { apiValues, CAMPAIGN_REGISTRY_MAP, defOf, MAIN_SITE, makeCampaign, makeCampaignComponent } from '../../../../__tests__/mocks/website-experience.mock';
import { newComponent } from '../../website-experience/values';
import { evenly } from './VariantsSection';
import { campaignSchema, newCampaignValues, toCampaignInput, toCampaignValues, weightsTotal, type CampaignFormValues, type VariantValues } from './website-campaign.types';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const bar = () => ({ ...newComponent(defOf('ANNOUNCEMENT_BAR'), [MAIN_SITE]), id: 'comp-bar-1', values: { ...newComponent(defOf('ANNOUNCEMENT_BAR'), []).values, heading: 'Hi', cta_label: 'Go', cta_url: '/pods' } });
const values = (over: Partial<CampaignFormValues> = {}): CampaignFormValues => ({ ...newCampaignValues(CAMPAIGN_REGISTRY_MAP, 'Asia/Kolkata'), name: 'Diwali', sites: ['MAIN'], components: [bar()], ...over });
const variant = (key: string, weight: string, overrides: VariantValues['overrides'] = []): VariantValues => ({ key, name: `Variant ${key}`, weight, overrides });

const wrong = (form: CampaignFormValues, complete = true) => {
  const read = campaignSchema(translator(), { registry: CAMPAIGN_REGISTRY_MAP, complete }).safeParse(form);
  return read.success ? [] : read.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
};
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

describe('a campaign', () => {
  it('that has everything can be published', () => {
    expect(wrong(values())).toEqual([]);
  });

  it('can be kept as a draft with nothing but its name', () => {
    expect(wrong({ ...newCampaignValues(CAMPAIGN_REGISTRY_MAP, 'Asia/Kolkata'), name: 'Diwali' }, false)).toEqual([]);
    expect(wrong({ ...newCampaignValues(CAMPAIGN_REGISTRY_MAP, 'Asia/Kolkata'), name: 'D' }, false)).toEqual(['name: Use at least 3 characters.']);
  });

  it('needs a website and something that shows before visitors see it', () => {
    expect(wrong(values({ sites: [], components: [] }))).toEqual(
      expect.arrayContaining(['sites: Pick at least one website.', 'components: Nothing would show: add a component, or turn one on.']),
    );
    expect(wrong(values({ components: [{ ...bar(), enabled: false }] }))).toContain('components: Nothing would show: add a component, or turn one on.');
  });

  it('has one page of its own at most', () => {
    const page = { ...newComponent(defOf('LANDING_PAGE'), [MAIN_SITE]) };
    expect(wrong(values({ components: [page, { ...page, id: 'another-page' }] }), false)).toEqual(['components: Only one component can be a page of its own.']);
  });

  it('holds its name, its tag and its priority to the server’s limits', () => {
    expect(wrong(values({ name: 'x'.repeat(81) }))).toEqual(['name: Keep it under 80 characters.']);
    expect(wrong(values({ description: 'x'.repeat(501) }))).toEqual(['description: Keep it under 500 characters.']);
    expect(wrong(values({ utm_campaign: 'Diwali Offer' }))).toEqual(['utm_campaign: Use small letters and numbers joined with - or _.']);
    expect(wrong(values({ utm_campaign: 'diwali_offer-2' }))).toEqual([]);
    expect(wrong(values({ priority: '101' }))).toEqual(['priority: A whole number from 0 to 100.']);
    expect(wrong(values({ timezone: '' }))).toEqual(['timezone: This is needed.']);
  });

  it('needs something its goal can measure', () => {
    expect(wrong(values({ goal: 'LEAD' }))).toEqual(['goal: A lead is counted when a form is sent: add a Lead form in the Content step, or pick another goal.']);
    expect(wrong(values({ goal: 'LEAD' }), false)).toEqual([]);
    const noButton = { ...bar(), values: { ...bar().values, cta_label: '', cta_url: '' } };
    expect(wrong(values({ components: [noButton] }))).toEqual(['goal: A press is counted only on a button: give a component Button text and a Button link in the Content step, or pick another goal.']);
    // A link that is hidden is none.
    expect(wrong(values({ components: [{ ...noButton, values: { ...noButton.values, cta_url: '/pods' } }] }))).toHaveLength(1);
    const form = newComponent(defOf('LEAD_FORM'), [MAIN_SITE]);
    expect(wrong(values({ goal: 'LEAD', components: [{ ...form, values: { ...form.values, heading: 'Hi' } }] }))).toEqual([]);
  });

  it('ends after it starts, and in the future', () => {
    expect(wrong(values({ starts_at: ahead(5), ends_at: ahead(2) }))).toEqual(['ends_at: The end must be after the start.']);
    expect(wrong(values({ ends_at: ahead(-1) }))).toEqual(['ends_at: This end has passed already.']);
    expect(wrong(values({ starts_at: ahead(1), ends_at: ahead(2) }))).toEqual([]);
    expect(wrong(values({ starts_at: ahead(5), ends_at: ahead(2) }), false)).toEqual([]);
  });

  it('does not look at a component whose type it does not know', () => {
    const unknown = { ...bar(), id: 'comp-new-1', type: 'SPARKLER' as never };
    expect(wrong(values({ components: [bar(), unknown] }))).toEqual([]);
  });
});

describe('an A/B test', () => {
  it('gives every visitor exactly one variant', () => {
    expect(wrong(values({ variants: [variant('A', '50'), variant('B', '40')] }))).toEqual(['variants: The shares add up to 90%; they must add up to 100%.']);
    expect(wrong(values({ variants: [variant('A', '50'), variant('B', '40')] }), false)).toEqual([]);
    expect(wrong(values({ variants: [variant('A', '60'), variant('B', '40')] }))).toEqual([]);
  });

  it('names each variant and gives it a whole share', () => {
    expect(wrong(values({ variants: [variant('A', '99'), { ...variant('B', '0'), name: '' }] }), false)).toEqual(['variants.1.name: This is needed.', 'variants.1.weight: A whole number from 1 to 100.']);
  });

  it('holds what a variant changes to the component’s own rules', () => {
    const changed = variant('B', '50', [{ component_id: 'comp-bar-1', values: { cta_url: 'nowhere' } }, { component_id: 'gone', values: { cta_url: 'nowhere' } }]);
    expect(wrong(values({ variants: [variant('A', '50'), changed] }))).toEqual(['variants.1.overrides.0.values.cta_url: Use a path (/contact), an anchor (#pricing) or a full https:// address.']);
  });

  it('shares visitors out evenly, what is left over going to the control', () => {
    expect(evenly([variant('A', ''), variant('C', ''), variant('D', '')]).map(({ key, weight }) => `${key}${weight}`)).toEqual(['A34', 'B33', 'C33']);
    expect(weightsTotal([variant('A', '50'), variant('B', 'x')])).toBe(50);
  });
});

describe('between the form and the API', () => {
  it('starts blank, or from a template with ids of its own and the goal its form calls for', () => {
    expect(newCampaignValues(CAMPAIGN_REGISTRY_MAP, 'Asia/Kolkata')).toMatchObject({ name: '', goal: 'CTA_CLICK', objective: 'OTHER', sites: [], components: [], priority: '50', timezone: 'Asia/Kolkata' });
    const template = {
      key: 'hosts',
      name: 'Host onboarding',
      description: 'Finds hosts',
      objective: 'HOST_ONBOARDING' as const,
      sites: ['EARNWITH' as const],
      components: [makeCampaignComponent({ id: 'tpl-form', type: 'LEAD_FORM', placement: 'INLINE_PRIMARY', values: apiValues({ heading: 'Host with us', lead_type: 'HOST_LEAD', form_fields: ['EMAIL'] }) })],
    };
    const started = newCampaignValues(CAMPAIGN_REGISTRY_MAP, 'Asia/Kolkata', template);
    expect(started).toMatchObject({ name: 'Host onboarding', objective: 'HOST_ONBOARDING', sites: ['EARNWITH'], goal: 'LEAD' });
    expect(started.components[0].id).not.toBe('tpl-form');
  });

  it('reads a saved campaign and sends it back as it was', () => {
    const saved = makeCampaign({
      starts_at: '2027-01-01T00:00:00.000Z',
      winner_variant: 'B',
      variants: [
        { __typename: 'WebsiteCampaignVariant', key: 'A', name: 'Control', weight: 50, overrides: [] },
        { __typename: 'WebsiteCampaignVariant', key: 'B', name: 'Louder', weight: 50, overrides: [{ __typename: 'WebsiteCampaignVariantOverride', component_id: 'comp-bar-1', values: apiValues({ heading: 'LAST DAY' }) }] },
      ],
    });
    const form = toCampaignValues(saved, CAMPAIGN_REGISTRY_MAP);
    expect(form.variants[1]).toEqual({ key: 'B', name: 'Louder', weight: '50', overrides: [{ component_id: 'comp-bar-1', values: { heading: 'LAST DAY' } }] });
    const input = toCampaignInput(form, CAMPAIGN_REGISTRY_MAP);
    expect(input).toMatchObject({ name: 'Diwali offer', sites: ['MAIN'], starts_at: '2027-01-01T00:00:00.000Z', ends_at: null, priority: 50, utm_campaign: 'diwali-offer', goal: 'CTA_CLICK' });
    expect(input.components).toEqual([expect.objectContaining({ id: 'comp-bar-1', type: 'ANNOUNCEMENT_BAR', values: { heading: 'Diwali offer', cta_label: 'See pods', cta_url: '/pods', theme: 'BRAND', align: 'CENTER', sticky: false } })]);
    expect(input.variants).toEqual([
      { key: 'A', name: 'Control', weight: 50, overrides: [] },
      { key: 'B', name: 'Louder', weight: 50, overrides: [{ component_id: 'comp-bar-1', values: { heading: 'LAST DAY' } }] },
    ]);
  });

  it('leaves an empty tag to the server, and what was written for a component that is gone', () => {
    const input = toCampaignInput(values({ variants: [variant('A', '50'), variant('B', '50', [{ component_id: 'gone', values: { heading: 'x' } }])] }), CAMPAIGN_REGISTRY_MAP);
    expect(input).not.toHaveProperty('utm_campaign');
    expect(input.variants?.[1].overrides).toEqual([]);
  });
});
