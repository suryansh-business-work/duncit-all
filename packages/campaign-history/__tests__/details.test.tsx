import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { CampaignAbout, CampaignClickedLinks, CampaignEventTimeline, CampaignLink, CampaignRecipientFacts, CampaignRecipientNotice, CampaignStory } from '../src';
import { at, campaign, event, mount, recipient, settingsMock, shown } from './fixtures';

const fact = (id: string) => screen.queryByTestId(`campaign-fact-${id}`)?.lastElementChild?.textContent;
const factLabel = (id: string) => screen.queryByTestId(`campaign-fact-${id}`)?.firstElementChild?.textContent;
const about = (id: string) => screen.queryByTestId(`campaign-about-${id}`)?.lastElementChild?.textContent;

describe('the facts of one person’s part', () => {
  it('who they are, when each thing first happened, how often, and the money', () => {
    const row = recipient({ opened_at: at(5), open_count: 3, clicked_at: at(6), click_count: 2, conversions: 1, revenue: 499.5 });
    mount(<CampaignRecipientFacts recipient={row} channel="EMAIL" currency="₹" />);
    expect(factLabel('address')).toBe('Email');
    expect(fact('address')).toBe('asha@example.com');
    expect(factLabel('person')).toBe('Type');
    expect(fact('person')).toBe('Duncit account');
    expect(fact('added')).toBe(shown(at(0)));
    expect(fact('sent')).toBe(shown(at(1)));
    expect(fact('opened')).toBe(shown(at(5)));
    expect(fact('opens')).toBe('3');
    expect(fact('clicks')).toBe('2');
    expect(fact('unsubscribed')).toBe('—');
    expect(fact('conversions')).toBe('1');
    expect(fact('revenue')).toBe('₹499.50');
    expect(fact('cost')).toBeUndefined();
    expect(screen.getByText('First opened')).toBeInTheDocument();
  });

  it('every time is in the zone and the format the admin chose', async () => {
    const settings = {
      __typename: 'PublicAppSettings', date_format: 'yyyy/MM/dd', time_format: 'HH:mm', time_zone: 'America/New_York', time_source: 'SERVER',
      custom_time: null, custom_time_set_at: null, server_time: at(0), min_signup_age: 18, draft_retention_days: 30, happening_nearby_days: 7,
    };
    mount(<CampaignRecipientFacts recipient={recipient()} channel="EMAIL" />, [], settingsMock(settings));
    await waitFor(() => expect(fact('sent')).toContain('2026/11/20'));
    expect(fact('sent')).toContain('05:01');
  });

  it('a WhatsApp message in its own words, with what it cost', () => {
    mount(<CampaignRecipientFacts recipient={recipient({ person_type: 'WA_USER_LEAD', address: '+919876543210', opened_at: at(5), replied_at: at(9), cost: 0.8631 })} channel="WHATSAPP" />);
    expect(screen.getByText('First read')).toBeInTheDocument();
    expect(factLabel('address')).toBe('WhatsApp number');
    expect(fact('address')).toBe('+919876543210');
    expect(fact('person')).toBe('WhatsApp lead');
    expect(fact('replied')).toBe(shown(at(9)));
    expect(fact('cost')).toBe('₹0.86');
  });
});

describe('an app popup', () => {
  it('reaches an account, which has no address to show', () => {
    mount(<CampaignRecipientFacts recipient={recipient({ address: '', delivered_at: null, opened_at: at(2), open_count: 1, dismissed_at: at(3) })} channel="POPUP" />);
    expect(fact('address')).toBeUndefined();
    expect(fact('delivered')).toBeUndefined();
    expect(factLabel('opened')).toBe('First seen');
    expect(fact('dismissed')).toBe(shown(at(3)));
  });
});

describe('somebody it did not reach', () => {
  it('is told why, first', () => {
    const { unmount } = mount(<CampaignRecipientNotice recipient={recipient({ status: 'SKIPPED', reason_code: 'OPTED_OUT' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Left out: Asked not to get marketing messages.');
    unmount();
    mount(<CampaignRecipientNotice recipient={recipient({ status: 'FAILED', reason: '550 mailbox full' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not be sent: 550 mailbox full');
  });

  it('is not mentioned once it was sent', () => {
    const { container } = mount(<CampaignRecipientNotice recipient={recipient()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('a link', () => {
  it('opens in a new tab, and anything that is not a web address stays text', () => {
    mount(
      <>
        <CampaignLink url="https://duncit.com/pods?utm_campaign=x" />
        <CampaignLink url="javascript:alert(1)" />
      </>,
    );
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://duncit.com/pods?utm_campaign=x');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('javascript:alert(1)').closest('a')).toBeNull();
  });
});

const clicks = [
  event({ id: 'c1', kind: 'CLICKED', source: 'LINK', at: at(6), url: 'https://duncit.com/pods', device_type: 'MOBILE', os: 'Android', browser: 'Chrome', city: 'Pune', region: 'MH', country: 'IN' }),
  event({ id: 'c2', kind: 'CLICKED', source: 'LINK', at: at(8), url: 'https://duncit.com/pods' }),
  event({ id: 'c3', kind: 'CLICKED', source: 'LINK', at: at(9), url: 'https://duncit.com/clubs' }),
];

describe('the links they followed', () => {
  it('each with how often and when last', () => {
    mount(<CampaignClickedLinks events={clicks} />);
    const items = within(screen.getByTestId('campaign-links')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      `https://duncit.com/podsClicked 2 times, last ${shown(at(8))}`,
      `https://duncit.com/clubsClicked once, ${shown(at(9))}`,
    ]);
  });

  it('are nothing when they followed none', () => {
    const { container } = mount(<CampaignClickedLinks events={[event()]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('everything they did', () => {
  it('in order, each with the time, the device, the place, the link and how it is known', () => {
    mount(<CampaignEventTimeline recipient={recipient({ delivered_at: null, opened_at: at(5) })} events={[event({ device_type: 'DESKTOP', os: 'Windows', browser: 'Edge' }), clicks[0]]} channel="EMAIL" />);
    const steps = within(screen.getByTestId('campaign-timeline')).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      `Sent${shown(at(1))}`,
      `Opened${shown(at(5))} · Computer · Windows · EdgeKnown from the open pixel`,
      `Clicked a link${shown(at(6))} · Phone · Android · Chrome · Pune, MH, INhttps://duncit.com/pods`,
    ]);
  });

  it('in the words of the channel, without saying how it is known when it cannot', () => {
    mount(<CampaignEventTimeline recipient={recipient({ sent_at: null, delivered_at: null })} events={[event({ kind: 'OPENED', source: 'CARRIER_PIGEON' })]} channel="WHATSAPP" />);
    expect(screen.getByRole('listitem')).toHaveTextContent(`Read${shown(at(5))}`);
    expect(screen.queryByText(/Known from/)).toBeNull();
  });

  it('says so when they did nothing', () => {
    mount(<CampaignEventTimeline recipient={recipient({ sent_at: null, delivered_at: null })} events={[]} channel="EMAIL" />);
    expect(screen.getByText('They have not done anything with it yet.')).toBeInTheDocument();
  });

  it('the links come before it, when there are any', () => {
    const { unmount } = mount(<CampaignStory recipient={recipient()} events={clicks} channel="EMAIL" />);
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual(['Links they clicked', 'Everything they did']);
    expect(within(screen.getByRole('region', { name: 'Links they clicked' })).getAllByRole('link')).toHaveLength(2);
    unmount();
    mount(<CampaignStory recipient={recipient()} events={[event()]} channel="EMAIL" />);
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual(['Everything they did']);
  });
});

describe('the campaign itself', () => {
  it('where it is, who it was for, when it ran and who made it', () => {
    mount(<CampaignAbout campaign={campaign({ state: 'PAUSED', scheduled_at: at(0), ends_at: at(30), error: 'The mail server refused us' })} />);
    expect(about('state')).toBe('Paused');
    expect(about('audience')).toBe('Pune members');
    expect(about('scheduled')).toBe(shown(at(0)));
    expect(about('started')).toBe(shown(at(1)));
    expect(about('finished')).toBe(shown(at(4)));
    expect(about('ends')).toBe(shown(at(30)));
    expect(about('createdBy')).toBe('Ravi Kumar');
    expect(about('description')).toBe('Weekend pods in Pune');
    expect(about('problem')).toBe('The mail server refused us');
  });

  it('leaves out what it does not have, and names an audience that has no name of its own', () => {
    mount(
      <CampaignAbout campaign={campaign({ audience: { kind: 'ALL_USERS', name: '' }, description: '', created_by: '', started_at: null, sent_at: null })} />,
    );
    expect(about('audience')).toBe('Every active Duncit account');
    for (const id of ['scheduled', 'started', 'finished', 'ends', 'createdBy', 'description', 'problem']) expect(about(id)).toBeUndefined();
  });
});
