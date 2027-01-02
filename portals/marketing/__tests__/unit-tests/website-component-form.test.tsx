import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { fallbackT } from '@duncit/shell';
import { z } from 'zod';
import { renderCampaigns, settled } from '../campaign-testkit';
import { CAMPAIGN_REGISTRY_MAP, defOf, MAIN_SITE, OCCASION_REGISTRY_MAP, SITES_LIST } from '../mocks/website-experience.mock';

vi.mock('../../src/components/DateTimeField', async () => ({ default: (await import('../mocks/website-fields.mock')).MomentBox }));
vi.mock('../../src/components/MediaPickerField', async () => ({ default: (await import('../mocks/website-fields.mock')).MediaBox }));

import ComponentForm, { componentSchema } from '../../src/pages/website-experience/component-form';
import AddComponentDialog from '../../src/pages/website-experience/editor/steps/AddComponentDialog';
import ComponentAccordions from '../../src/pages/website-experience/editor/steps/ComponentAccordions';
import RulesForm from '../../src/pages/website-experience/editor/steps/RulesForm';
import PlacementSelect from '../../src/pages/website-experience/editor/steps/PlacementSelect';
import PagesField from '../../src/pages/website-experience/editor/fields/PagesField';
import TimezoneField from '../../src/pages/website-experience/editor/fields/TimezoneField';
import type { ComponentDef, ComponentValues, ExperienceFormValues, Site } from '../../src/pages/website-experience/types';
import { newComponent } from '../../src/pages/website-experience/values';

/** A component's form, built from the registry: what is asked for, and what comes and goes with it. */

const registry = new Map([...CAMPAIGN_REGISTRY_MAP, ...OCCASION_REGISTRY_MAP]);

interface HarnessProps {
  type: string;
  over?: Partial<ComponentValues>;
  sites?: Site[];
  children: (def: ComponentDef) => React.ReactNode;
}

function Harness({ type, over = {}, sites = ['MAIN', 'ADS'], children }: Readonly<HarnessProps>) {
  const def = defOf(type);
  const resolver = zodResolver(z.looseObject({ components: z.array(componentSchema(fallbackT, { registry, complete: true })) }));
  const form = useForm<ExperienceFormValues>({
    defaultValues: { name: '', description: '', sites, components: [{ ...newComponent(def, [MAIN_SITE]), ...over }], starts_at: '', ends_at: '', timezone: 'Asia/Kolkata', priority: '50' },
    resolver: resolver as never,
    mode: 'onTouched',
  });
  return (
    <FormProvider {...form}>
      {children(def)}
      <button type="button" onClick={() => form.trigger()}>
        check
      </button>
      <output data-testid="form">{JSON.stringify(form.watch())}</output>
    </FormProvider>
  );
}

const open = (type: string, over?: Partial<ComponentValues>, sites?: Site[]) =>
  renderCampaigns(
    <Harness type={type} over={over} sites={sites}>
      {(def) => <ComponentForm index={0} def={def} folder="/website-campaigns" />}
    </Harness>,
  );
const openRules = (type: string, over?: Partial<ComponentValues>, converts = true) =>
  renderCampaigns(
    <Harness type={type} over={over}>
      {(def) => <RulesForm index={0} def={def} converts={converts} />}
    </Harness>,
  );
const held = (): ExperienceFormValues => JSON.parse(screen.getByTestId('form').textContent ?? '{}');
const component = () => held().components[0];
const field = (name: string | RegExp) => screen.getByLabelText(name);
const type = (name: string | RegExp, value: string) => fireEvent.change(field(name), { target: { value } });
const pick = async (label: string | RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('the fields of a component', () => {
  it('are the registry’s, grouped and named in the console’s words', () => {
    open('ANNOUNCEMENT_BAR');
    const groups = screen.getAllByRole('region').map((group) => group.getAttribute('aria-label'));
    expect(groups).toEqual(['Words', 'Buttons', 'Look']);
    expect(field(/^Heading/)).toBeRequired();
    expect(field('Badge')).not.toBeRequired();
    expect(screen.queryByLabelText(/Picture/)).not.toBeInTheDocument();
  });

  it('come and go with the ones they depend on', async () => {
    open('ANNOUNCEMENT_BAR');
    expect(screen.queryByLabelText(/^Button link/)).not.toBeInTheDocument();
    type('Button text', 'See pods');
    expect(field(/^Button link/)).toBeInTheDocument();
    type('Button text', '');
    expect(screen.queryByLabelText(/^Button link/)).not.toBeInTheDocument();

    await pick('Colours', 'My own colours');
    expect(field('Background colour (needed)')).toBeInTheDocument();
    expect(field('Button colour')).toBeInTheDocument();
    await pick('Colours', 'Duncit red');
    expect(screen.queryByLabelText('Background colour (needed)')).not.toBeInTheDocument();
  });

  it('count what is written against the registry’s length', () => {
    open('ANNOUNCEMENT_BAR');
    type(/^Heading/, ' Two for one ');
    expect(screen.getByText('11 of 90 characters.')).toBeInTheDocument();
  });

  it('say what is wrong with each of them', async () => {
    open('ANNOUNCEMENT_BAR');
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('This is needed.')).toBeInTheDocument();
    expect(field(/^Heading/)).toHaveAttribute('aria-invalid', 'true');
    type(/^Heading/, 'Hi');
    type('Button text', 'Go');
    fireEvent.change(field(/^Button link/), { target: { value: 'nowhere' } });
    fireEvent.blur(field(/^Button link/));
    expect(await screen.findByText(/Use a path \(\/contact\)/)).toBeInTheDocument();
  });

  it('say how readable the words are on their own colours', async () => {
    open('ANNOUNCEMENT_BAR', { values: { ...newComponent(defOf('ANNOUNCEMENT_BAR'), []).values, heading: 'Hi', theme: 'CUSTOM', background_color: '#FFFFFF', text_color: '#777777' } });
    expect(screen.getByText(/Text on background/)).toBeInTheDocument();
    type('Text colour (needed)', '#EEEEEE');
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText(/It cannot be read on the background/)).toBeInTheDocument();
  });

  it('take a switch, a choice, a moment on the record’s clock and the words at zero', async () => {
    open('HERO_BANNER');
    fireEvent.click(screen.getByRole('switch', { name: 'Add a countdown' }));
    fireEvent.change(field('Counts down to'), { target: { value: new Date(2027, 0, 1, 18, 30).toISOString() } });
    // Half past six in the evening in India, wherever the console is opened.
    await waitFor(() => expect(component().values.countdown_to).toBe('2027-01-01T13:00:00.000Z'));
    expect(screen.getByText('Time in Asia/Kolkata.')).toBeInTheDocument();
    await pick('At zero', 'Show other words');
    type(/^Text at zero/, 'It has started');
    expect(component().values).toMatchObject({ show_countdown: true, countdown_end: 'SHOW_TEXT', countdown_end_text: 'It has started' });
  });

  it('take pictures and videos, filed where the system keeps them', () => {
    open('VIDEO_BANNER');
    expect(field('Video')).toHaveAttribute('data-accept', 'video/*');
    expect(field('Still before the video plays')).toHaveAttribute('data-accept', 'image/*');
    expect(field('Video')).toHaveAttribute('data-folder', '/website-campaigns');
    type('Video', 'https://cdn.duncit.com/a.mp4');
    expect(component().values.video_url).toBe('https://cdn.duncit.com/a.mp4');
  });

  it('take several choices at once', async () => {
    open('LEAD_FORM');
    const asks = /What the form asks besides the name/;
    fireEvent.mouseDown(screen.getByRole('combobox', { name: asks }));
    fireEvent.click(await screen.findByRole('option', { name: 'Address' }));
    expect(component().values.form_fields).toEqual(['EMAIL', 'PHONE', 'CITY', 'ADDRESS']);
  });

  it('take marks, colours and how they move', async () => {
    open('FLOATING_ELEMENTS');
    fireEvent.click(screen.getByRole('button', { name: 'Diya' }));
    expect(component().values.shapes).toEqual(['DIYA']);
    for (let added = 0; added < 7; added += 1) {
      const add = screen.getByRole('button', { name: 'Add colour' });
      if (!(add as HTMLButtonElement).disabled) fireEvent.click(add);
    }
    // The registry takes six.
    expect(component().values.colors).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Add colour' })).toBeDisabled();
    await pick('Movement', 'Rise');
    await pick('How many', 'Many');
    expect(component().values).toMatchObject({ motion: 'RISE', intensity: 'HIGH' });
  });

  it('take the sections of a page, up to as many as it has', async () => {
    open('LANDING_PAGE');
    const add = () => screen.getByRole('button', { name: 'Add a section' });
    for (let n = 0; n < 6; n += 1) fireEvent.click(add());
    expect(add()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove section 6' }));
    const first = screen.getAllByLabelText('Heading').at(-5) as HTMLElement;
    fireEvent.change(first, { target: { value: 'How it works' } });
    expect(component().values.sections).toHaveLength(5);
    expect((component().values.sections as { heading: string }[])[0].heading).toBe('How it works');
    expect(field(/^Page address/)).toBeRequired();
    // What was written is checked as it is added.
    await settled();
  });

  it('take a number where the registry has one', () => {
    const def = defOf('CONFETTI');
    renderCampaigns(
      <Harness type="CONFETTI">{() => <ComponentForm index={0} def={{ ...def, fields: [{ ...def.fields[0], key: 'amount', type: 'NUMBER', help: 'How much there is.', max_length: null }] }} folder="/f" />}</Harness>,
    );
    expect(field('How much there is.')).toHaveAttribute('type', 'number');
  });
});

describe('a component as a newer server may send it', () => {
  const openFields = (type: string, fields: (def: ComponentDef) => ComponentDef['fields'], over?: Partial<ComponentValues>) =>
    renderCampaigns(
      <Harness type={type} over={over}>
        {(def) => <ComponentForm index={0} def={{ ...def, fields: fields(def) }} folder="/f" />}
      </Harness>,
    );
  const only = (key: string) => (def: ComponentDef) => def.fields.filter((one) => one.key === key).map((one) => ({ ...one, max: null, depends_on_field: null }));

  it('has lists without a limit', async () => {
    openFields('LANDING_PAGE', only('sections'));
    const add = () => screen.getByRole('button', { name: 'Add a section' });
    for (let n = 0; n < 8; n += 1) fireEvent.click(add());
    expect(component().values.sections).toHaveLength(8);
    expect(add()).toBeEnabled();
    await settled();
  });

  it('has colours without a limit', () => {
    openFields('CONFETTI', only('colors'));
    const before = (component().values.colors as string[]).length;
    for (let n = 0; n < 7; n += 1) fireEvent.click(screen.getByRole('button', { name: 'Add colour' }));
    expect(component().values.colors).toHaveLength(before + 7);
    expect(screen.getByRole('button', { name: 'Add colour' })).toBeEnabled();
  });

  it('holds nothing where something was expected, and can be written all the same', async () => {
    openFields('LANDING_PAGE', only('sections'), { values: { sections: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a section' }));
    expect(component().values.sections).toEqual([{ heading: '', body: '', image_url: '' }]);
    await settled();
  });

  it('holds no moment yet', () => {
    openFields('COUNTDOWN_BANNER', only('countdown_to'), { values: { countdown_to: null } });
    expect(screen.getByText(/Time in Asia\/Kolkata/)).toBeInTheDocument();
  });

  it('holds no picture yet', () => {
    openFields('PROMO_POPUP', only('image_desktop'), { values: { image_desktop: null } });
    const picture = screen.getByRole('textbox');
    expect(picture).toHaveValue('');
    fireEvent.change(picture, { target: { value: 'https://ik.imagekit.io/duncit/a.png' } });
    expect(component().values.image_desktop).toBe('https://ik.imagekit.io/duncit/a.png');
  });

  it('says what is wrong with its sections', async () => {
    openFields('LANDING_PAGE', only('sections'), { values: { sections: [{ heading: 'x'.repeat(200), body: '', image_url: '' }] } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a section' }));
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect((await screen.findAllByText(/Keep it under 90 characters|At most/)).length).toBeGreaterThan(0);
  });

  it('starts an empty difference from an empty text', async () => {
    open('ANNOUNCEMENT_BAR', { values: { heading: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    await pick('Write a field differently', 'Heading');
    expect(component().site_overrides).toEqual([{ site: 'ADS', values: { heading: '' } }]);
  });

  it('has words nobody can read yet while its own colours are not picked', () => {
    open('ANNOUNCEMENT_BAR', { values: { ...newComponent(defOf('ANNOUNCEMENT_BAR'), []).values, theme: 'CUSTOM', background_color: null, text_color: null } });
    expect(within(screen.getByRole('region', { name: 'Look' })).getByText('Text on background: contrast not measurable')).toBeInTheDocument();
  });

  it('is left out where the console does not know its type', () => {
    renderCampaigns(<Harness type="CONFETTI">{() => <ComponentAccordions registry={new Map()}>{() => <p>its fields</p>}</ComponentAccordions>}</Harness>);
    expect(screen.queryByText('its fields')).not.toBeInTheDocument();
    expect(screen.queryByTestId('component-0')).not.toBeInTheDocument();
  });

  it('is offered by its own name and help while the console has no words for it', () => {
    const onPick = vi.fn();
    const sparkler = { ...defOf('CONFETTI'), type: 'SPARKLER', help: 'Sparks at the cursor.' };
    renderCampaigns(<AddComponentDialog open components={[sparkler]} onPick={onPick} onClose={vi.fn()} />);
    expect(screen.getByText('Sparks at the cursor.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('SPARKLER'));
    expect(onPick).toHaveBeenCalledWith(sparkler);
  });
});

describe('what differs on one website', () => {
  it('is not asked about a record that is on one website', () => {
    open('ANNOUNCEMENT_BAR', {}, ['MAIN']);
    expect(screen.queryByRole('group', { name: 'Which websites you are writing for' })).not.toBeInTheDocument();
  });

  it('is written a field at a time, starting from what it says everywhere', async () => {
    open('ANNOUNCEMENT_BAR', { values: { ...newComponent(defOf('ANNOUNCEMENT_BAR'), []).values, heading: 'For everyone' } });
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    expect(screen.getByText(/Nothing differs on Duncit Ads/)).toBeInTheDocument();
    await pick('Write a field differently', 'Heading');
    expect(field(/^Heading/)).toHaveValue('For everyone');
    type(/^Heading/, 'For advertisers');
    expect(component().site_overrides).toEqual([{ site: 'ADS', values: { heading: 'For advertisers' } }]);
    // The same words everywhere else are untouched.
    fireEvent.click(screen.getByRole('button', { name: 'All websites' }));
    expect(field(/^Heading/)).toHaveValue('For everyone');
  });

  it('keeps each website’s own, and only what a website may change', async () => {
    open('LEAD_FORM', { site_overrides: [{ site: 'MAIN', values: { heading: 'Main' } }] });
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Write a field differently' }));
    const offered = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(offered).toContain('Heading');
    expect(offered).not.toContain('What the form asks besides the name');
    fireEvent.click(screen.getByRole('option', { name: 'Text' }));
    type('Text', 'Reach people near you');
    expect(component().site_overrides).toEqual([
      { site: 'MAIN', values: { heading: 'Main' } },
      { site: 'ADS', values: { body: 'Reach people near you' } },
    ]);
  });

  it('leaves what another website says as it is', async () => {
    open('ANNOUNCEMENT_BAR', {
      site_overrides: [
        { site: 'MAIN', values: { heading: 'Main' } },
        { site: 'ADS', values: { heading: 'Ads' } },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    await pick('Write a field differently', 'Badge');
    expect(component().site_overrides).toEqual([
      { site: 'MAIN', values: { heading: 'Main' } },
      { site: 'ADS', values: { heading: 'Ads', badge: '' } },
    ]);
  });

  it('is the same again once the last difference is taken away', () => {
    open('ANNOUNCEMENT_BAR', { site_overrides: [{ site: 'ADS', values: { heading: 'Ads', badge: 'New' } }] });
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop writing Badge differently' }));
    expect(component().site_overrides).toEqual([{ site: 'ADS', values: { heading: 'Ads' } }]);
    fireEvent.click(screen.getByRole('button', { name: 'Stop writing Heading differently' }));
    expect(component().site_overrides).toEqual([]);
    // Pressing the website that is open leads back to all of them.
    fireEvent.click(screen.getByRole('button', { name: 'Duncit Ads' }));
    expect(field(/^Heading/)).toBeRequired();
  });
});

describe('the rules of a component', () => {
  it('are all asked of a popup', async () => {
    openRules('PROMO_POPUP');
    expect(screen.getByText('A dialog can always be closed.')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Visitors can close it' })).not.toBeInTheDocument();
    expect(field('Hours a closed one stays away')).toHaveValue(24);
    await pick('When it appears', 'After some scrolling');
    type('Percent of the page scrolled', '60');
    await pick('When it appears', 'After some seconds');
    expect(screen.queryByLabelText('Percent of the page scrolled')).not.toBeInTheDocument();
    expect(field('Seconds to wait')).toHaveValue(5);
    await pick('How often one visitor sees it', 'Once in some hours');
    type('Hours in between', '48');
    fireEvent.click(screen.getByRole('switch', { name: 'Stop showing it to a visitor who converted' }));
    expect(component()).toMatchObject({ trigger: 'DELAY', scroll_percent: '60', frequency: 'ONCE_PER_PERIOD', frequency_hours: '48', suppress_after_conversion: true });
    expect(screen.getByText(/counts against the safeguards/)).toBeInTheDocument();
  });

  it('are not asked of what does not have them', () => {
    openRules('LOGO_VARIANT', {}, false);
    expect(screen.getByRole('combobox', { name: 'Screens' })).toBeInTheDocument();
    for (const name of ['When it appears', 'How often one visitor sees it']) expect(screen.queryByRole('combobox', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByText(/counts against the safeguards/)).not.toBeInTheDocument();
  });

  it('name the one screen and the one moment an exit popup has', () => {
    openRules('EXIT_INTENT_POPUP');
    expect(screen.getByText('This component only shows on this screen.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Screens/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('combobox', { name: 'When it appears' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('ask how long a closed one stays away only while it can be closed', () => {
    openRules('ANNOUNCEMENT_BAR');
    expect(field('Hours a closed one stays away')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Visitors can close it' }));
    expect(screen.queryByLabelText('Hours a closed one stays away')).not.toBeInTheDocument();
    // A bar is simply there, so it waits for nothing.
    expect(screen.queryByRole('combobox', { name: 'When it appears' })).not.toBeInTheDocument();
  });

  it('say what each setting does', async () => {
    openRules('PROMO_POPUP');
    expect(screen.getByText('What makes the component appear.')).toBeInTheDocument();
    expect(screen.getByText('How often the same visitor is shown it.')).toBeInTheDocument();
    expect(field('Hours a closed one stays away')).toHaveAccessibleDescription('After a visitor closes it, it stays hidden for this many hours.');
    await pick('When it appears', 'After some scrolling');
    expect(field('Percent of the page scrolled')).toHaveAccessibleDescription('It appears once the visitor has scrolled this far down the page.');
    await pick('When it appears', 'After some seconds');
    expect(field('Seconds to wait')).toHaveAccessibleDescription('It appears this many seconds after the page opens.');
    await pick('How often one visitor sees it', 'Once in some hours');
    expect(field('Hours in between')).toHaveAccessibleDescription('The shortest wait before the same visitor sees it again.');
  });

  it('say what closing does', () => {
    openRules('ANNOUNCEMENT_BAR');
    expect(screen.getByRole('switch', { name: 'Visitors can close it' })).toHaveAccessibleDescription('On: the visitor gets a close button.');
  });

  it('do not ask an occasion about conversions', () => {
    openRules('OCCASION_CTA', {}, false);
    expect(screen.queryByRole('switch', { name: /converted/ })).not.toBeInTheDocument();
  });
});

describe('where a component goes', () => {
  const openPlace = (type: string, sites = [MAIN_SITE], over?: Partial<ComponentValues>) =>
    renderCampaigns(
      <Harness type={type} over={over}>
        {(def) => <PlacementSelect index={0} def={def} sites={sites} />}
      </Harness>,
    );

  it('is only where its type has a place on every chosen website', async () => {
    const withoutUpper = { ...SITES_LIST[2], placements: SITES_LIST[2].placements.filter(({ placement }) => placement !== 'INLINE_PRIMARY') };
    openPlace('LEAD_FORM', [MAIN_SITE, withoutUpper], { placement: 'INLINE_SECONDARY' });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Place' }));
    expect((await screen.findAllByRole('option')).map((one) => one.textContent)).toEqual(['Home page, lower half', 'Dialog over the page']);
  });

  it('brings its rules along: a dialog can be closed and does not come back with every page', async () => {
    openPlace('LEAD_FORM', [MAIN_SITE], { dismissible: false });
    expect(component()).toMatchObject({ placement: 'INLINE_PRIMARY', trigger: 'IMMEDIATE', frequency: 'EVERY_VISIT' });
    await pick('Place', 'Dialog over the page');
    expect(component()).toMatchObject({ placement: 'POPUP', dismissible: true, frequency: 'ONCE_PER_SESSION' });
  });

  it('takes away a trigger the new place does not have', async () => {
    openPlace('LEAD_FORM', [MAIN_SITE], { placement: 'POPUP', trigger: 'DELAY', frequency: 'ONCE_PER_SESSION' });
    await pick('Place', 'Home page, upper half');
    expect(component()).toMatchObject({ placement: 'INLINE_PRIMARY', trigger: 'IMMEDIATE', frequency: 'ONCE_PER_SESSION' });
  });

  it('says when a chosen website no longer has the place', () => {
    openPlace('HERO_BANNER', [{ ...MAIN_SITE, placements: [] }]);
    expect(screen.getByText(/does not have this place/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Place' })).toHaveTextContent('Opening banner');
  });
});

describe('pages and time zones', () => {
  it('are picked from the websites’ own pages, or typed, each once', async () => {
    renderCampaigns(
      <Harness type="CONFETTI">{() => <PagesField name="components.0.pages" label="Pages" hint="Empty shows everywhere." options={[{ path: '/about', label: 'About' }]} />}</Harness>,
    );
    const input = screen.getByRole('combobox', { name: 'Pages' });
    fireEvent.mouseDown(input);
    fireEvent.click(await screen.findByRole('option', { name: 'About (/about)' }));
    fireEvent.change(input, { target: { value: ' /blog/* ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: '/blog/*' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(component().pages).toEqual(['/about', '/blog/*']);
    expect(screen.getByText('Empty shows everywhere.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'nowhere' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText(/A page starts with \//)).toBeInTheDocument();
  });

  it('are none where the form holds none', () => {
    renderCampaigns(<Harness type="CONFETTI" over={{ pages: null as never }}>{() => <PagesField name="components.0.pages" label="Pages" hint="Empty shows everywhere." options={[]} />}</Harness>);
    const input = screen.getByRole('combobox', { name: 'Pages' });
    fireEvent.change(input, { target: { value: '/about' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(component().pages).toEqual(['/about']);
  });

  it('are one of the zones this browser knows', async () => {
    renderCampaigns(<Harness type="CONFETTI">{() => <TimezoneField />}</Harness>);
    const input = screen.getByRole('combobox', { name: 'Time zone' });
    expect(input).toHaveValue('Asia/Kolkata');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Asia/Dub' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Asia/Dubai' }));
    expect(held().timezone).toBe('Asia/Dubai');
  });
});
