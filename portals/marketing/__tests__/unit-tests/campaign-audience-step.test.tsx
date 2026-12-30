import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns } from '../campaign-testkit';
import { CAMPAIGN_LISTS, audienceCheckMock, campaignListsMock, makeAudienceCheck } from '../mocks';
import AudienceStep from '../../src/pages/campaigns/wizard/audience/AudienceStep';
import { MAX_EXCLUDED, NO_AUDIENCE, type AudienceValue, type ReadyMade } from '../../src/pages/campaigns/wizard/audience/audience';
import { useAudienceGate } from '../../src/pages/campaigns/wizard/audience/useAudienceGate';
import type { CampaignChannel } from '../../src/pages/campaigns/channels';
import type { CampaignAudienceList, CampaignDevice } from '../../src/pages/campaigns/queries';

interface HarnessProps {
  channel?: CampaignChannel;
  initial?: AudienceValue;
  devices?: CampaignDevice[];
  readyMade?: ReadyMade[];
}

/** A wizard around the step: it holds the value and asks whether the step may be left. */
function Harness({ channel = 'EMAIL', initial = NO_AUDIENCE, devices: initialDevices, readyMade = ['ALL_USERS', 'SUBSCRIBERS'] }: Readonly<HarnessProps>) {
  const [value, setValue] = useState(initial);
  const [devices, setDevices] = useState(initialDevices);
  const [templateParams, setTemplateParams] = useState<string[]>();
  const [verdict, setVerdict] = useState('');
  const gate = useAudienceGate({ channel, audience: value, devices, templateParams, campaignId: 'c1' });
  return (
    <>
      <AudienceStep
        channel={channel}
        value={value}
        onChange={setValue}
        gate={gate}
        readyMade={devices ? undefined : readyMade}
        devices={devices && { value: devices, error: devices.length === 0 ? 'Pick at least one device' : undefined, onChange: setDevices }}
      />
      <button type="button" onClick={() => setTemplateParams(['{{first_name}}'])}>
        Fill the variable
      </button>
      <button type="button" onClick={() => setVerdict(gate.verify() ? 'next' : 'blocked')}>
        Next
      </button>
      <output data-testid="verdict">{verdict}</output>
    </>
  );
}

const renderStep = (mocks: MockedResponse[], props: HarnessProps = {}) => renderCampaigns(<Harness {...props} />, { mocks: [campaignListsMock(), ...mocks] });

const audienceBox = () => screen.getByRole('combobox', { name: /^Audience/ });
const excludeBox = () => screen.getByRole('combobox', { name: 'Leave out these lists' });

/** Opens a picker and presses the line with this name. */
const pick = async (box: HTMLElement, name: RegExp) => {
  fireEvent.mouseDown(box);
  fireEvent.click(await screen.findByRole('option', { name }));
};

const pressNext = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const verdict = () => screen.getByTestId('verdict').textContent;
const problem = () => screen.queryByTestId('audience-problem');

/** A check answered a while after it is asked has settled. */
const SLOW = { timeout: 4_000 };
const sentence = () => screen.findByTestId('check-sentence', undefined, SLOW);

const onlyFor = (listId: string) => (variables: Record<string, unknown>) => (variables.audience as { list_id?: string }).list_id === listId;

describe('picking who gets it', () => {
  it('offers the ready-made audiences and the saved lists, grouped, with how many each holds', async () => {
    renderStep([]);
    fireEvent.mouseDown(audienceBox());
    const list = await screen.findByRole('listbox');
    await within(list).findByRole('option', { name: /Pune venues/ });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Every active Duncit account',
      'Newsletter subscribers',
      'Pune regulars1,284 people · Live',
      'Goa weekenders1 person · Fixed',
      'Pune venues60 people · Live, add only',
    ]);
    expect(within(list).getByText('In-App Audience')).toBeInTheDocument();
    expect(within(list).getByText('CRM Audience')).toBeInTheDocument();
    expect(within(list).getByText('Ready-made')).toBeInTheDocument();
  });

  it('asks nothing until one is picked, and cannot go on', () => {
    renderStep([]);
    expect(screen.getByText('Pick an audience to see how many people it reaches.')).toBeInTheDocument();
    pressNext();
    expect(verdict()).toBe('blocked');
    // The field itself says to pick one, so the panel does not say it again.
    expect(problem()).not.toBeInTheDocument();
  });

  it('links to a new audience in a tab of its own', () => {
    renderStep([]);
    const link = screen.getByRole('link', { name: /Create a new audience/ });
    expect(link).toHaveAttribute('href', '/audience');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('reads the lists again each time it is opened, so one made in another tab is there', async () => {
    const fresh: CampaignAudienceList = { id: 'l9', name: 'Made just now', kind: 'IN_APP', mode: 'LIVE', member_count: 3 };
    renderCampaigns(<Harness />, { mocks: [campaignListsMock(CAMPAIGN_LISTS, { times: 1 }), campaignListsMock([...CAMPAIGN_LISTS, fresh])] });
    // The lists as they were when the step opened.
    await waitFor(() => expect(screen.queryByText('Loading audiences…')).not.toBeInTheDocument());
    fireEvent.mouseDown(audienceBox());
    expect(await screen.findByRole('option', { name: /Made just now/ }, SLOW)).toBeInTheDocument();
  });

  it('says when the lists cannot be read, and a later try that fails too changes nothing', async () => {
    renderCampaigns(<Harness />, { mocks: [campaignListsMock([], { failWith: 'Lists are away' })] });
    expect(await screen.findByText('Lists are away')).toBeInTheDocument();
    fireEvent.mouseDown(audienceBox());
    await waitFor(() => expect(screen.queryByText('Lists are away')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Lists are away')).toBeInTheDocument());
  });

  it('forgets an audience that is cleared', async () => {
    renderStep([audienceCheckMock()]);
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    fireEvent.click(screen.getAllByTitle('Clear')[0]);
    expect(screen.getByText('Pick an audience to see how many people it reaches.')).toBeInTheDocument();
  });
});

describe('the audience check', () => {
  it('asks as soon as a list is picked, and says how many it reaches and why the rest are left out', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(undefined, { onRequest })]);
    await pick(audienceBox(), /Pune regulars/);
    expect(screen.getAllByText('Checking who can be reached…')[0]).toBeInTheDocument();
    expect(await sentence()).toHaveTextContent('You picked 1,284 people. 912 can get this email. 372 will be left out.');
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] }, campaign_id: 'c1' });
    expect(screen.getByTestId('skip-OPTED_OUT')).toHaveTextContent('Asked not to get marketing messages300');
    expect(screen.getByTestId('skip-NO_EMAIL')).toHaveTextContent('No email address72');
    expect(screen.getByRole('progressbar', { name: 'Share of the audience that can be reached' })).toHaveAttribute('aria-valuenow', '71');
    expect(screen.getByText('Checked 30 Nov 2026 · 11:30')).toBeInTheDocument();
  });

  it('goes on only once somebody says the rest may be left out', async () => {
    renderStep([audienceCheckMock()]);
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    pressNext();
    expect(verdict()).toBe('blocked');
    expect(problem()).toHaveTextContent('Tick the box to continue without the people who are left out.');
    const agree = screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' });
    fireEvent.click(agree);
    expect(problem()).not.toBeInTheDocument();
    pressNext();
    expect(verdict()).toBe('next');
    // Taken back, it blocks again.
    fireEvent.click(agree);
    pressNext();
    expect(verdict()).toBe('blocked');
  });

  it('asks for no such word when everybody can be reached', async () => {
    renderStep([audienceCheckMock(makeAudienceCheck({ total: 40, reachable: 40, skips: [] }))]);
    await pick(audienceBox(), /Every active Duncit account/);
    expect(await sentence()).toHaveTextContent('You picked 40 people. 40 can get this email.');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
    pressNext();
    expect(verdict()).toBe('next');
  });

  it('refuses at once when nobody can be reached', async () => {
    renderStep([audienceCheckMock(makeAudienceCheck({ total: 12, reachable: 0, skips: [{ reason: 'NO_EMAIL', count: 12 }] }))]);
    await pick(audienceBox(), /Pune venues/);
    expect(await sentence()).toHaveTextContent('You picked 12 people. 0 can get this email. 12 will be left out.');
    expect(problem()).toHaveTextContent('Nobody in this audience can be reached, so there is nothing to send.');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    pressNext();
    expect(verdict()).toBe('blocked');
  });

  it('says when nobody is in it at all', async () => {
    renderStep([audienceCheckMock(makeAudienceCheck({ total: 0, reachable: 0, skips: [] }))]);
    await pick(audienceBox(), /Newsletter subscribers/);
    expect(await sentence()).toHaveTextContent('Nobody is in this audience right now.');
    expect(screen.getByRole('progressbar', { name: /Share of the audience/ })).toHaveAttribute('aria-valuenow', '0');
  });

  it('cannot be passed while it is still asking', async () => {
    renderStep([audienceCheckMock(makeAudienceCheck({ reachable: 1284, skips: [] }), { delay: 1_500 })]);
    await pick(audienceBox(), /Pune regulars/);
    pressNext();
    expect(verdict()).toBe('blocked');
    expect(problem()).toHaveTextContent('Wait for the check to finish.');
    await sentence();
    expect(problem()).not.toBeInTheDocument();
  });

  it('says when it fails, and can be asked again', async () => {
    renderStep([audienceCheckMock(undefined, { failWith: 'The check broke', times: 1 }), audienceCheckMock()]);
    await pick(audienceBox(), /Pune regulars/);
    expect(await screen.findByText('The check broke', undefined, SLOW)).toBeInTheDocument();
    pressNext();
    expect(problem()).toHaveTextContent('Check the audience again before you continue.');
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await sentence()).toHaveTextContent('912 can get this email.');
  });

  it('keeps saying so when asking again fails as well', async () => {
    renderStep([audienceCheckMock(undefined, { failWith: 'The check broke' })]);
    await pick(audienceBox(), /Pune regulars/);
    await screen.findByText('The check broke', undefined, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.queryByText('The check broke')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('The check broke')).toBeInTheDocument(), SLOW);
  });

  it('has to be agreed to again when the answer changes', async () => {
    renderStep([audienceCheckMock(undefined, { times: 1 }), audienceCheckMock(makeAudienceCheck({ reachable: 900, checked_at: '2026-11-30T07:00:00.000Z' }))]);
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    fireEvent.click(screen.getByRole('checkbox', { name: /Continue with 912/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByRole('checkbox', { name: 'Continue with 900 and leave out the rest' }, SLOW)).not.toBeChecked();
    pressNext();
    expect(verdict()).toBe('blocked');
  });

  it('drops an answer that comes after another audience was picked', async () => {
    renderStep([
      audienceCheckMock(makeAudienceCheck({ total: 111, reachable: 111, skips: [] }), { when: onlyFor('l1'), delay: 900 }),
      audienceCheckMock(makeAudienceCheck({ total: 60, reachable: 60, skips: [] }), { when: onlyFor('l3') }),
    ]);
    await pick(audienceBox(), /Pune regulars/);
    // Long enough for the first to be asked, and not for it to be answered.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await pick(audienceBox(), /Pune venues/);
    expect(await sentence()).toHaveTextContent('You picked 60 people.');
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(screen.getByTestId('check-sentence')).toHaveTextContent('You picked 60 people.');
  });
});

describe('a WhatsApp campaign’s variables', () => {
  const filled = (variables: Record<string, unknown>) => Array.isArray(variables.template_params);
  const agreed = async () => {
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fill the variable' }));
  };

  it('are asked about once they are filled, and leave the word given standing when nobody has to be left out for one', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(undefined, { when: (variables) => !filled(variables) }), audienceCheckMock(makeAudienceCheck({ checked_at: '2026-11-30T07:00:00.000Z' }), { when: filled, onRequest })], { channel: 'WHATSAPP' });
    await agreed();
    expect(await screen.findByText('Checked 30 Nov 2026 · 12:30', undefined, SLOW)).toBeInTheDocument();
    expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ channel: 'WHATSAPP', template_params: ['{{first_name}}'] }));
    expect(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' })).toBeChecked();
    pressNext();
    expect(verdict()).toBe('next');
  });

  it('name whoever has nothing for one, who has to be agreed to as well', async () => {
    const fewer = makeAudienceCheck({ reachable: 880, skips: [{ reason: 'OPTED_OUT', count: 372 }, { reason: 'MISSING_VARIABLE', count: 32 }] });
    renderStep([audienceCheckMock(undefined, { when: (variables) => !filled(variables) }), audienceCheckMock(fewer, { when: filled })], { channel: 'WHATSAPP' });
    await agreed();
    expect(await screen.findByTestId('skip-MISSING_VARIABLE', undefined, SLOW)).toHaveTextContent('A variable of the message would be empty for them32');
    expect(screen.getByRole('checkbox', { name: 'Continue with 880 and leave out the rest' })).not.toBeChecked();
    pressNext();
    expect(verdict()).toBe('blocked');
  });
});

describe('an audience kept from a saved campaign', () => {
  const initial: AudienceValue = { kind: 'PEOPLE', list_id: '', exclude_list_ids: [], people: ['u1', 'u2'] };

  it('is checked as it was saved, and is still there after another one was looked at', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(undefined, { onRequest })], { channel: 'WHATSAPP', initial, readyMade: ['ALL_USERS', 'PEOPLE'] });
    expect(audienceBox()).toHaveValue('People picked one by one');
    expect(screen.getByText('Kept from when this campaign was saved. Pick another audience to change it.')).toBeInTheDocument();
    await sentence();
    expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'PEOPLE', people: ['u1', 'u2'], exclude_list_ids: [] } }));
    await pick(audienceBox(), /Every active Duncit account/);
    await waitFor(() => expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'ALL_USERS', exclude_list_ids: [] } })), SLOW);
    await pick(audienceBox(), /People picked one by one/);
    await waitFor(() => expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'PEOPLE', people: ['u1', 'u2'], exclude_list_ids: [] } })), SLOW);
  });
});

describe('leaving lists out', () => {
  it('is asked about with the check, and a list cannot be left out of itself', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(undefined, { onRequest })]);
    await pick(audienceBox(), /Pune regulars/);
    fireEvent.mouseDown(excludeBox());
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Goa weekenders1 person · Fixed', 'Pune venues60 people · Live, add only']);
    fireEvent.click(options[0]);
    await sentence();
    expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] } }));
  });

  it('ends for a list that becomes the audience', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(undefined, { onRequest })], { initial: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: ['l2'] } });
    expect(await screen.findByRole('button', { name: 'Goa weekenders' })).toBeInTheDocument();
    await pick(audienceBox(), /Goa weekenders/);
    await waitFor(() => expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'LIST', list_id: 'l2', exclude_list_ids: [] } })), SLOW);
  });

  it('stops at as many as the server takes', async () => {
    const many: CampaignAudienceList[] = Array.from({ length: MAX_EXCLUDED + 1 }, (_, index) => ({ id: `m${index}`, name: `List ${index}`, kind: 'IN_APP', mode: 'LIVE', member_count: 1 }));
    renderCampaigns(<Harness initial={{ kind: '', list_id: '', exclude_list_ids: many.slice(0, MAX_EXCLUDED).map((list) => list.id) }} />, { mocks: [campaignListsMock(many)] });
    await screen.findByRole('button', { name: 'List 0' });
    fireEvent.mouseDown(excludeBox());
    expect(await screen.findByRole('option', { name: /List 20/ })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('consent among the people reached', () => {
  it('says how many said yes and how many never answered', async () => {
    const counted = makeAudienceCheck({ total: 5, reachable: 5, skips: [], consented: 2, without_consent: 3 });
    renderStep([audienceCheckMock(counted)], { channel: 'EMAIL' });
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    const consent = screen.getByTestId('consent-reach');
    expect(consent).toHaveTextContent('Said yes to marketing2');
    expect(consent).toHaveTextContent('Never answered about marketing3');
  });

  it('says nothing where nobody is counted', async () => {
    renderStep([audienceCheckMock(makeAudienceCheck({ total: 1, reachable: 1, skips: [] }))], { channel: 'EMAIL' });
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    expect(screen.queryByTestId('consent-reach')).not.toBeInTheDocument();
  });
});

describe('an app campaign', () => {
  const appCheck = makeAudienceCheck({
    total: 100,
    reachable: 70,
    skips: [{ reason: 'NO_ACCOUNT', count: 30 }],
    accounts: 70,
    no_account: 30,
    push: [
      { device: 'ANDROID', count: 40 },
      { device: 'IOS', count: 12 },
    ],
    without_push: 18,
  });

  it('says how many have an account, how many do not, and what each device can push to', async () => {
    renderStep([audienceCheckMock(appCheck)], { channel: 'NOTIFICATION', devices: ['ANDROID', 'IOS'] });
    await pick(audienceBox(), /Pune venues/);
    expect(await sentence()).toHaveTextContent('You picked 100 people. 70 can get this notification. 30 will be left out.');
    const reach = screen.getByTestId('app-reach');
    expect(reach).toHaveTextContent('70 people have a Duncit account. 30 do not, and will not be touched.');
    expect(reach).toHaveTextContent('Android app: 40 get a push');
    expect(reach).toHaveTextContent('iOS app: 12 get a push');
    expect(reach).toHaveTextContent('18 people get no push and see it when they open the app.');
    expect(within(reach).getByTestId('push-ANDROID-ANDROID')).toBeInTheDocument();
  });

  it('says only what there is to say when everybody has one and gets a push', async () => {
    const all = makeAudienceCheck({ total: 1, reachable: 1, skips: [], accounts: 1, no_account: 0, push: [{ device: 'WEB', count: 1 }], without_push: 0 });
    renderStep([audienceCheckMock(all)], { channel: 'POPUP', devices: ['WEB'] });
    await pick(audienceBox(), /Pune regulars/);
    await sentence();
    expect(screen.getByTestId('app-reach')).toHaveTextContent('1 person has a Duncit account.Mobile website: 1 get a push');
  });

  it('is asked again for the devices it is shown on', async () => {
    const onRequest = vi.fn();
    renderStep([audienceCheckMock(appCheck, { onRequest })], { channel: 'NOTIFICATION', devices: ['WEB', 'ANDROID', 'IOS'] });
    await pick(audienceBox(), /Pune venues/);
    await sentence();
    fireEvent.click(screen.getByRole('button', { name: 'Mobile website' }));
    await waitFor(() => expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ devices: ['ANDROID', 'IOS'] })), SLOW);
  });

  it('needs at least one device', () => {
    renderStep([], { channel: 'STATUS', devices: ['IOS'] });
    expect(screen.getByText('Pick one or more.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'iOS app' }));
    expect(screen.getByText('Pick at least one device')).toBeInTheDocument();
  });

  it('is offered no ready-made audience unless its wizard offers one', async () => {
    renderStep([], { channel: 'STATUS', devices: ['IOS'] });
    fireEvent.mouseDown(audienceBox());
    await screen.findByRole('option', { name: /Pune regulars/ });
    expect(screen.queryByRole('option', { name: 'Newsletter subscribers' })).not.toBeInTheDocument();
  });
});
