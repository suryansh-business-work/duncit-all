import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import type { Lead } from '@/features/leads/useLead';
import type { LeadKind } from '@/features/leads/leadKinds';
import * as docs from '@/graphql/strategic';
import { gqlRequest } from '@/services/graphql.client';
import { entity, job, strategicServer, type Answer, type Answers } from '@/test-strategic-fixture';
import { renderWithTheme } from '@/test-utils';
import { leadPaneFor, leadTabLabel, leadTabsFor } from '../lead/leadTabs';
import { StrategicNetworkTab } from '../lead/tabs/StrategicNetworkTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockOpenURL = jest.fn().mockResolvedValue(true);
jest.mock('react-native/Libraries/Linking/Linking', () => ({
  __esModule: true,
  default: { openURL: (url: string) => mockOpenURL(url) },
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ push: jest.fn(), navigate: jest.fn() }),
}));

/** Lead › Strategic Network: the centre and its research, as the CRM portal's tab shows them. */

const request = gqlRequest as jest.Mock;
const LEAD = { id: 'lead-e1', name: 'Clay Circle', contacts: [] } as unknown as Lead;
const serve = (over?: Answers) => request.mockImplementation(strategicServer(over));
const callsTo = (doc: unknown) =>
  request.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);

/** Lets the reads answer and the list's and the map's typing pauses pass. */
const settle = (ms = 800) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const openTab = async (kind: LeadKind = 'HOST_LEAD') => {
  renderWithTheme(
    <StrategicNetworkTab kind={kind} id="lead-e1" lead={LEAD} onChanged={jest.fn()} />,
  );
  // The lead’s own read first, then what it opens.
  await settle();
  await settle();
};
const openAs = (over: Parameters<typeof entity>[0]) => {
  serve([
    [docs.CrmAppStrategicLeadNetworkDocument, () => ({ strategicLeadNetwork: entity(over) })],
  ]);
  return openTab();
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('where the tab is', () => {
  it('follows Quality on host, venue and community leads, and is on no other lead', () => {
    for (const kind of ['HOST_LEAD', 'VENUE_LEAD', 'COMMUNITY_LEAD'] as const) {
      const tabs = leadTabsFor(kind);
      expect(tabs[tabs.indexOf('quality') + 1]).toBe('strategic-network');
      expect(leadPaneFor(kind, 'strategic-network')).toBe(StrategicNetworkTab);
    }
    expect(leadTabsFor('CREATOR_LEAD')).not.toContain('strategic-network');
    expect(leadPaneFor('ECOMM_LEAD', 'strategic-network')).toBeNull();
    expect(leadTabLabel('strategic-network', (key) => key, LEAD)).toBe('strategic.networkTab');
  });

  it('draws nothing for a lead that cannot be a centre', async () => {
    await openTab('CREATOR_LEAD');
    expect(screen.queryByTestId('lead-strategic-network-tab')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});

describe('opening it', () => {
  it('reads this lead’s network and starts no research', async () => {
    await openTab('COMMUNITY_LEAD');
    expect(callsTo(docs.CrmAppStrategicLeadNetworkDocument)).toEqual([
      { type: 'COMMUNITY', lead_id: 'lead-e1' },
    ]);
    expect(callsTo(docs.CrmAppRefreshStrategicResearchDocument)).toEqual([]);
    expect(screen.getByText('Partners around Clay Circle')).toBeOnTheScreen();
  });

  it('says what went wrong, and reads it again', async () => {
    let down = true;
    const answer: Answer = () => {
      if (down) throw new Error('The network is off.');
      return { strategicLeadNetwork: entity() };
    };
    serve([[docs.CrmAppStrategicLeadNetworkDocument, answer]]);
    await openTab();
    expect(screen.getByText('The network is off.')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(screen.getByTestId('strategic-network')).toBeOnTheScreen();
  });
});

describe('the centre', () => {
  it('shows what kind of place it is, its address and how it was found', async () => {
    await openTab();
    const centre = within(screen.getByTestId('strategic-anchor'));
    expect(centre.getByText('Past event venue')).toBeOnTheScreen();
    expect(centre.getByText('Kiln Cafe, 12 Park Road')).toBeOnTheScreen();
    expect(centre.getByText(/^Found via CRM address, Checked on /)).toBeOnTheScreen();
    expect(centre.getByText('Quality score: 72')).toBeOnTheScreen();
    await press('strategic-partner');
    expect(mockOpenURL).toHaveBeenCalledWith('https://onboarding.example/hosts/e1');
  });

  it('with no verified place it guesses none, and warns when it may be another branch', async () => {
    await openAs({
      lat: null,
      lng: null,
      identity_pending: true,
      directions_url: null,
      last_job_id: null,
    });
    expect(screen.getByTestId('strategic-no-place')).toHaveTextContent(/No verified location yet/);
    expect(screen.getByTestId('strategic-identity-pending')).toHaveTextContent(/which branch/);
    expect(screen.queryByTestId('strategic-directions')).toBeNull();
    expect(callsTo(docs.CrmAppStrategicResearchJobDocument)).toEqual([]);
    await press('strategic-view-map');
    expect(screen.getByTestId('strategic-map-no-anchor')).toBeOnTheScreen();
  });

  it('leaves out every fact that is not known', async () => {
    await openAs({
      centre_kind: null,
      location_source: null,
      location_verified_at: null,
      location_label: '',
      address: '',
      identity_pending: true,
      identity_note: 'Same website as Clay Circle, Kanpur.',
    });
    const centre = within(screen.getByTestId('strategic-anchor'));
    expect(centre.queryByText('Centre')).toBeNull();
    expect(centre.queryByText('How it was found')).toBeNull();
    expect(centre.getByText('Gomti Nagar, Lucknow')).toBeOnTheScreen();
    expect(centre.getByText('Same website as Clay Circle, Kanpur.')).toBeOnTheScreen();
  });

  it.each([
    [true, 'Location updated.'],
    [false, 'No source gave a location. Nothing was guessed.'],
  ])('checks the location again (found: %s)', async (resolved, message) => {
    const answer: Answer = () => ({ resolveStrategicLocation: { resolved } });
    serve([[docs.CrmAppResolveStrategicLocationDocument, answer]]);
    await openTab();
    await press('strategic-locate');
    expect(callsTo(docs.CrmAppResolveStrategicLocationDocument)).toEqual([{ id: 'e1' }]);
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([{ id: 'e1' }]);
    await press('strategic-anchor-notice-close');
    expect(screen.queryByText(message)).toBeNull();
  });

  it('keeps the place it has when the check fails, and says so', async () => {
    const answer: Answer = () => {
      throw new Error();
    };
    serve([[docs.CrmAppResolveStrategicLocationDocument, answer]]);
    await openTab();
    await press('strategic-locate');
    expect(screen.getByText('Could not save. Try again.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([]);
  });
});

describe('the research', () => {
  const running = (over = {}) =>
    job({ status: 'RUNNING', phase: 'DISCOVER', progress: 40, minutes_left: 3, ...over });
  const withJob = (read: () => unknown, more: Answers = []) =>
    serve([
      [docs.CrmAppStrategicResearchJobDocument, () => ({ strategicResearchJob: read() })],
      ...more,
    ]);

  it('shows every count, who started it and what it cost', async () => {
    await openTab();
    const progress = within(screen.getByTestId('strategic-progress'));
    expect(progress.getByLabelText('Found: 9')).toBeOnTheScreen();
    expect(progress.getByLabelText('Added to CRM: 2')).toBeOnTheScreen();
    expect(
      progress.getByText(/^Started by Asha · AI cost \$0\.13, 1200 tokens/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('strategic-cancel')).toBeNull();
    expect(screen.queryByTestId('strategic-job-notes')).toBeNull();
  });

  it('follows a running one, and reads the partners again when it adds one', async () => {
    let now = running();
    withJob(() => now);
    await openTab();
    expect(screen.getByText('Searching public sources. About 3 minutes left')).toBeOnTheScreen();
    expect(screen.getByTestId('strategic-refresh-all')).toBeDisabled();
    const read = callsTo(docs.CrmAppStrategicResultsTableDocument).length;
    await settle(4000);
    expect(callsTo(docs.CrmAppStrategicResultsTableDocument)).toHaveLength(read);

    now = running({ stats: { ...now.stats, connections: 3 }, minutes_left: null });
    await settle(4000);
    expect(screen.getByText(/Working out how long this takes/)).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicResultsTableDocument)).toHaveLength(read + 1);

    now = job();
    await settle(4000);
    const polls = callsTo(docs.CrmAppStrategicResearchJobDocument).length;
    await settle(20000);
    expect(callsTo(docs.CrmAppStrategicResearchJobDocument)).toHaveLength(polls);
  });

  it('stops only after a yes', async () => {
    let now = running();
    const cancel: Answer = () => {
      now = job({ status: 'CANCELLED', scheduled: true });
      return { cancelStrategicResearch: { id: 'job1', status: 'CANCELLED' } };
    };
    withJob(() => now, [[docs.CrmAppCancelStrategicResearchDocument, cancel]]);
    await openTab();
    await press('strategic-cancel');
    await press('strategic-cancel-confirm-cancel');
    expect(callsTo(docs.CrmAppCancelStrategicResearchDocument)).toEqual([]);
    await press('strategic-cancel');
    await press('strategic-cancel-confirm-confirm');
    expect(callsTo(docs.CrmAppCancelStrategicResearchDocument)).toEqual([{ id: 'job1' }]);
    expect(screen.getByTestId('strategic-job-cancelled')).toBeOnTheScreen();
    expect(screen.getByText(/^Started by a schedule/)).toBeOnTheScreen();
  });

  it('says why one failed and what the sources said, and carries on', async () => {
    const notes = [{ source: 'Google Maps', message: 'Quota reached', at: '2026-12-11' }];
    const retry: Answer = () => ({ retryStrategicResearch: { id: 'job1', status: 'RUNNING' } });
    withJob(
      () => job({ status: 'FAILED', error_message: 'No key.', notes }),
      [[docs.CrmAppRetryStrategicResearchDocument, retry]],
    );
    await openTab();
    expect(screen.getByText('The research stopped: No key.')).toBeOnTheScreen();
    expect(screen.queryByText('Google Maps: Quota reached')).toBeNull();
    await press('strategic-job-notes');
    expect(screen.getByText('Google Maps: Quota reached')).toBeOnTheScreen();
    await press('strategic-retry');
    expect(callsTo(docs.CrmAppRetryStrategicResearchDocument)).toEqual([{ id: 'job1' }]);
  });

  it('says so when a stop or a retry is refused, and reads nothing again', async () => {
    let now = running();
    withJob(() => now);
    await openTab();
    await press('strategic-cancel');
    await press('strategic-cancel-confirm-confirm');
    const refused = () =>
      within(screen.getByTestId('strategic-progress-notice')).getByText('unexpected operation');
    expect(refused()).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([]);
    now = job({ status: 'FAILED' });
    await settle(4000);
    const read = callsTo(docs.CrmAppStrategicEntityDocument).length;
    await press('strategic-retry');
    expect(refused()).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toHaveLength(read);
  });
});

describe('the toolbar', () => {
  const refusal = (text: string | RegExp) =>
    within(screen.getByTestId('strategic-toolbar-notice')).getByText(text);

  it('researches the neighbourhood again', async () => {
    const started: Answer = () => ({ refreshStrategicResearch: { id: 'j2', status: 'RUNNING' } });
    serve([[docs.CrmAppRefreshStrategicResearchDocument, started]]);
    await openTab();
    await press('strategic-refresh-all');
    expect(callsTo(docs.CrmAppRefreshStrategicResearchDocument)).toEqual([{ anchor_id: 'e1' }]);
    expect(screen.getByText('Research started for Clay Circle.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toHaveLength(1);
  });

  it('shows why it could not start', async () => {
    await openTab();
    await press('strategic-refresh-all');
    expect(refusal('unexpected operation')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([]);
  });

  it.each(['PDF', 'XLSX'])('hands over a %s report of the same matches', async (format) => {
    const file = { filename: 'r', mime_type: 'm', base64: 'QQ==', count: 2, total: 5 };
    serve([[docs.CrmAppStrategicExportDocument, () => ({ strategicExport: file })]]);
    await openTab();
    await press('strategic-export');
    await press(`strategic-export-sheet-${format.toLowerCase()}`);
    const values = ['HOST', 'VENUE', 'COMMUNITY'];
    const query = { search: null, filters: [{ field: 'entity_type', op: 'in', values }] };
    expect(callsTo(docs.CrmAppStrategicExportDocument)).toEqual([
      { anchor_id: 'e1', job_id: null, query, format },
    ]);
    expect(Sharing.shareAsync).toHaveBeenCalled();
    expect(screen.getByText('Report has 2 of 5 partners.')).toBeOnTheScreen();
  });

  it('says so when the phone cannot share a file', async () => {
    const file = { filename: 'r', mime_type: 'm', base64: '', count: 0, total: 0 };
    serve([[docs.CrmAppStrategicExportDocument, () => ({ strategicExport: file })]]);
    await openTab();
    await press('strategic-export');
    await press('strategic-export-sheet-cancel');
    expect(callsTo(docs.CrmAppStrategicExportDocument)).toEqual([]);
    await press('strategic-export');
    await press('strategic-export-sheet-pdf');
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
    expect(refusal(/share/)).toBeOnTheScreen();
  });
});
