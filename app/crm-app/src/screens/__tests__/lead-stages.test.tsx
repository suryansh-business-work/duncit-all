import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { crmBlankStage } from '@duncit/utils';

import {
  CrmAppLeadStagesDocument,
  CrmAppSaveLeadStagesDocument,
  CrmAppSuggestLeadStagesDocument,
} from '@/graphql/leadStages';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { LeadStagesScreen } from '../lead-stages/LeadStagesScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockRoute: { params?: { leadType?: string } } = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useRoute: () => mockRoute,
}));

/** CRM › Leads › Settings › Lead Stages: one type's stages edited, checked, reassigned, saved, and the AI's list. */

const request = gqlRequest as jest.Mock;
const saved = (id: string, name: string, over: object = {}) => ({
  id,
  name,
  description: '',
  exit_criteria: '',
  tone: 'PRIMARY',
  phase: 'MARKETING',
  outcome: 'OPEN',
  probability: 10,
  target_days: 3,
  lead_count: 0,
  ...over,
});
const STAGES = [
  saved('a', 'New', { lead_count: 4 }),
  saved('b', 'Visit', {
    tone: 'INFO',
    phase: 'SALES',
    probability: 50,
    target_days: null,
    lead_count: 2,
  }),
  saved('c', 'Won', {
    tone: 'SUCCESS',
    phase: 'SALES',
    outcome: 'WON',
    probability: 100,
    target_days: null,
    lead_count: 1,
  }),
  saved('d', 'Lost', {
    tone: 'ERROR',
    phase: 'SALES',
    outcome: 'LOST',
    probability: 0,
    target_days: null,
  }),
];
const draft = (id: string | null, name: string, outcome: 'OPEN' | 'WON', probability: number) => ({
  id,
  name,
  description: '',
  exit_criteria: '',
  tone: 'INFO',
  phase: 'SALES',
  outcome,
  probability,
  target_days: outcome === 'OPEN' ? 5 : null,
});
const SUGGESTION = {
  reason: 'A site visit decides most venue deals.',
  stages: [
    draft('a', 'New', 'OPEN', 10),
    draft(null, 'Site visit', 'OPEN', 40),
    draft('c', 'Won', 'WON', 100),
  ],
};

type Handler = (vars: Record<string, unknown>) => unknown;
let read: Handler;
let save: Handler;
let suggest: Handler;
beforeEach(() => {
  jest.clearAllMocks();
  mockRoute.params = undefined;
  read = () => STAGES;
  save = () => STAGES;
  suggest = () => SUGGESTION;
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    if (doc === CrmAppLeadStagesDocument) return { crmLeadStages: await read(vars) };
    if (doc === CrmAppSaveLeadStagesDocument) return { saveCrmLeadStages: await save(vars) };
    if (doc === CrmAppSuggestLeadStagesDocument)
      return { suggestCrmLeadStages: await suggest(vars) };
    throw new Error('unexpected document');
  });
});

const calls = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const reads = () => calls(CrmAppLeadStagesDocument).map(([, vars]) => vars.entity_type);
const lastSave = () => calls(CrmAppSaveLeadStagesDocument).at(-1)?.[1].input;
const rowName = (index: number) => within(screen.getByTestId(`stage-edit-${index}`));
const open = async () => {
  renderWithTheme(<LeadStagesScreen />);
  await screen.findByTestId('stage-row-3');
};

describe('the list', () => {
  it('reads the venue stages and shows each with its outcome, win chance, days and leads', async () => {
    await open();
    expect(reads()).toEqual(['VENUE_LEAD']);
    expect(
      screen.getByText(
        'The stages each lead type moves through. Lead forms, lead lists, campaign audiences and the funnel all use them.',
      ),
    ).toBeOnTheScreen();
    expect(rowName(0).getByText('New')).toBeOnTheScreen();
    expect(rowName(0).getByText('10% win chance · 3 days')).toBeOnTheScreen();
    expect(rowName(0).getByText('4 leads')).toBeOnTheScreen();
    expect(rowName(1).getByText('50% win chance · No day limit')).toBeOnTheScreen();
    expect(rowName(2).queryByText(/win chance/)).toBeNull();
    expect(rowName(3).getByText('0 leads')).toBeOnTheScreen();
    expect(screen.getByTestId('stage-edit-1')).toHaveProp('aria-label', 'Edit Visit');
    expect(screen.getByTestId('stage-up-0')).toBeDisabled();
    expect(screen.getByTestId('stage-down-3')).toBeDisabled();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
  });

  it('moves a stage, says there are unsaved changes, and Discard brings the saved order back', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-down-0'));
    expect(rowName(0).getByText('Visit')).toBeOnTheScreen();
    expect(rowName(1).getByText('New')).toBeOnTheScreen();
    expect(screen.getByText('You have unsaved changes.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stage-up-1'));
    expect(rowName(0).getByText('New')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stage-down-0'));
    fireEvent.press(screen.getByTestId('stages-discard'));
    expect(rowName(0).getByText('New')).toBeOnTheScreen();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);
  });

  it('says a failed read failed, and reads again on retry', async () => {
    read = () => {
      throw new ApiError('Server down', 500);
    };
    renderWithTheme(<LeadStagesScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    read = () => STAGES;
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('stage-row-3')).toBeOnTheScreen();
  });

  it('reads again on pull to refresh, never over unsaved changes, and says when that read fails', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-down-0'));
    read = () =>
      [STAGES[1], STAGES[0], STAGES[2], STAGES[3]].map((s) => ({ ...s, name: `${s?.name} 2` }));
    const refresh = () =>
      screen.getByTestId('stages-scroll').props.refreshControl.props.onRefresh();
    await act(async () => refresh());
    expect(reads()).toHaveLength(2);
    expect(rowName(0).getByText('Visit')).toBeOnTheScreen();
    read = () => {
      throw new ApiError('Offline', 0);
    };
    await act(async () => refresh());
    expect(
      within(await screen.findByTestId('stages-load-error')).getByText('Offline'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('stage-row-3')).toBeOnTheScreen();
  });
});

describe('adding and editing', () => {
  it('adds an open stage after the last open one, edits it in the sheet and saves the whole list', async () => {
    save = () => [...STAGES.slice(0, 2), saved('e', 'Demo'), ...STAGES.slice(2)];
    await open();
    fireEvent.press(screen.getByTestId('stages-add'));
    expect(screen.getByTestId('stage-sheet')).toBeOnTheScreen();
    expect(rowName(2).getByText('Untitled stage')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('stage-name'), 'Demo');
    fireEvent.press(screen.getByTestId('stage-done'));
    expect(await rowName(2).findByText('Demo')).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-sheet')).toBeNull();
    fireEvent.press(screen.getByTestId('stages-save'));
    await waitFor(() => expect(lastSave()).toBeDefined());
    expect(lastSave().entity_type).toBe('VENUE_LEAD');
    expect(lastSave().reassign).toEqual([]);
    expect(lastSave().stages.map((s: { id?: string }) => s.id)).toEqual([
      'a',
      'b',
      undefined,
      'c',
      'd',
    ]);
    expect(lastSave().stages[2]).toEqual({ ...crmBlankStage(), id: undefined, name: 'Demo' });
    expect(lastSave().stages[3]).toMatchObject({
      outcome: 'WON',
      probability: null,
      target_days: null,
    });
    expect(
      within(await screen.findByTestId('stages-notice')).getByText('Stages saved.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
  });

  it('adds a lost stage at the end, and takes it away again when its sheet is closed without Done', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stages-add-lost'));
    expect(rowName(4).getByText('Lost')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stage-cancel'));
    expect(screen.queryByTestId('stage-row-4')).toBeNull();
    expect(screen.queryByTestId('stage-sheet')).toBeNull();
  });

  it('checks a stage in the sheet by the shared rules, and Cancel keeps the stage as it was', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-edit-0'));
    expect(screen.getByText('Edit New')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('stage-name'), '');
    fireEvent.changeText(screen.getByTestId('stage-probability'), '150');
    fireEvent.press(screen.getByTestId('stage-done'));
    expect(await screen.findByText('Give the stage a name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a whole number from 0 to 100.')).toBeOnTheScreen();
    expect(screen.getByText('Edit Untitled stage')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stage-cancel'));
    expect(rowName(0).getByText('New')).toBeOnTheScreen();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
  });

  it('a closed outcome has no win chance or day limit; an open one starts from the usual ones', async () => {
    let finish: (stages: typeof STAGES) => void = () => undefined;
    save = () => new Promise((resolve) => (finish = resolve));
    await open();
    fireEvent.press(screen.getByTestId('stage-edit-1'));
    fireEvent.press(screen.getByTestId('stage-outcome-LOST'));
    expect(screen.queryByTestId('stage-probability')).toBeNull();
    expect(screen.queryByTestId('stage-phase')).toBeNull();
    fireEvent.press(screen.getByTestId('stage-outcome-OPEN'));
    expect(screen.getByTestId('stage-probability')).toHaveProp('value', '50');
    expect(screen.getByTestId('stage-target-days')).toHaveProp('value', '7');
    fireEvent.press(screen.getByTestId('stage-outcome-LOST'));
    fireEvent.press(screen.getByTestId('stage-tone-WARNING'));
    fireEvent.press(screen.getByTestId('stage-done'));
    await waitFor(() => expect(rowName(1).queryByText(/win chance/)).toBeNull());
    fireEvent.press(screen.getByTestId('stages-save'));
    await waitFor(() =>
      expect(screen.getByTestId('stages-save')).toHaveProp('aria-label', 'Saving…'),
    );
    expect(screen.getByTestId('stages-save')).toHaveProp('aria-busy', true);
    expect(screen.getByTestId('stages-discard')).toBeDisabled();
    await act(async () => finish(STAGES));
    expect(await screen.findByTestId('stages-notice', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(lastSave().stages[1]).toMatchObject({
      id: 'b',
      outcome: 'LOST',
      tone: 'WARNING',
      phase: 'SALES',
      probability: null,
      target_days: null,
    });
  });
});

describe('list rules', () => {
  it('refuses a list without a Won stage, on the list, and sends nothing', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-remove-2'));
    fireEvent.press(screen.getByTestId('stages-save'));
    const error = await screen.findByTestId('stages-list-error');
    expect(within(error).getByText('Keep exactly one Won stage.')).toBeOnTheScreen();
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);
  });

  it('marks a stage named like another on its own row, and clears it once renamed', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-edit-1'));
    fireEvent.changeText(screen.getByTestId('stage-name'), ' new ');
    fireEvent.press(screen.getByTestId('stage-done'));
    expect(await rowName(1).findByText('new')).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-sheet')).toBeNull();
    fireEvent.press(screen.getByTestId('stages-save'));
    expect(await screen.findByTestId('stage-error-1')).toHaveTextContent(
      'Another stage already has this name.',
    );
    fireEvent.press(screen.getByTestId('stage-edit-1'));
    fireEvent.changeText(screen.getByTestId('stage-name'), 'Visit');
    fireEvent.press(screen.getByTestId('stage-done'));
    await waitFor(() => expect(screen.queryByTestId('stage-error-1')).toBeNull());
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);
  });

  it('words a refused save by the rule it broke, on the stage it is about, and keeps the draft', async () => {
    save = () => {
      throw new ApiError('Bad stages', 400, {
        code: 'BAD_USER_INPUT',
        reason: 'INVALID_STAGES',
        issues: [{ code: 'NAME_TOO_LONG', index: 0, message: 'name too long' }],
      });
    };
    await open();
    fireEvent.press(screen.getByTestId('stage-down-0'));
    // Let the refused save settle completely (the form ends its submit after the request fails).
    await act(async () => {
      fireEvent.press(screen.getByTestId('stages-save'));
    });
    const problem = screen.getByTestId('stages-problem-0');
    expect(within(problem).getByText('Stage 1: Use 40 characters or fewer.')).toBeOnTheScreen();
    expect(rowName(0).getByText('Visit')).toBeOnTheScreen();
    expect(screen.getByTestId('stages-unsaved')).toBeOnTheScreen();
    // A change after a submit checks the list again in the background; let that land.
    await act(async () => {
      fireEvent.press(screen.getByTestId('stage-down-1'));
    });
    expect(screen.queryByTestId('stages-problem-0')).toBeNull();
  });
});

describe('removed stages with leads', () => {
  it('asks where their leads go, needs a pick, then saves the moves', async () => {
    let refuse = true;
    save = () => {
      if (refuse)
        throw new ApiError('Too many', 400, { code: 'BAD_USER_INPUT', reason: 'TOO_MANY_LEADS' });
      return [STAGES[0], STAGES[2], STAGES[3]];
    };
    await open();
    fireEvent.press(screen.getByTestId('stage-remove-1'));
    fireEvent.press(screen.getByTestId('stages-save'));
    expect(await screen.findByTestId('stage-reassign')).toBeOnTheScreen();
    expect(screen.getByText('Visit (2 leads)')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stage-reassign-confirm'));
    expect(await screen.findByTestId('stage-reassign-0-error')).toHaveTextContent(
      'Pick a stage for these leads.',
    );
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);

    fireEvent.press(screen.getByTestId('stage-reassign-0'));
    fireEvent.press(screen.getByTestId('stage-reassign-0-New'));
    fireEvent.press(screen.getByTestId('stage-reassign-confirm'));
    const problem = await screen.findAllByText(
      'This save would move too many leads at once. Move some leads from the lead lists first.',
    );
    expect(problem.length).toBeGreaterThan(0);
    expect(screen.getByTestId('stage-reassign')).toBeOnTheScreen();

    refuse = false;
    fireEvent.press(screen.getByTestId('stage-reassign-confirm'));
    // A save that goes through re-reads the list into the form; give a slow runner time for it.
    expect(await screen.findByTestId('stages-notice', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-reassign')).toBeNull();
    expect(lastSave().reassign).toEqual([{ from: 'Visit', to: 'New' }]);
    expect(lastSave().stages.map((s: { id?: string }) => s.id)).toEqual(['a', 'c', 'd']);
  });

  it('does not ask about a removed stage without leads, and Cancel saves nothing', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-remove-1'));
    fireEvent.press(screen.getByTestId('stages-save'));
    await screen.findByTestId('stage-reassign');
    fireEvent.press(screen.getByTestId('stage-reassign-cancel'));
    expect(screen.queryByTestId('stage-reassign')).toBeNull();
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);

    fireEvent.press(screen.getByTestId('stages-discard'));
    fireEvent.press(screen.getByTestId('stage-remove-3'));
    fireEvent.press(screen.getByTestId('stages-add-lost'));
    fireEvent.changeText(screen.getByTestId('stage-name'), 'Dropped');
    fireEvent.press(screen.getByTestId('stage-done'));
    expect(await rowName(3).findByText('Dropped')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stages-save'));
    expect(await screen.findByTestId('stages-notice', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-reassign')).toBeNull();
    expect(lastSave().reassign).toEqual([]);
  });
});

describe('suggest with AI', () => {
  it('asks with or without a goal, shows the list and why, and puts it in the editor', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stages-ai'));
    fireEvent.press(screen.getByTestId('stage-ai-suggest'));
    expect(await screen.findByText(SUGGESTION.reason)).toBeOnTheScreen();
    expect(calls(CrmAppSuggestLeadStagesDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      goal: null,
    });
    const list = within(screen.getByTestId('stage-suggestion'));
    expect(list.getAllByText('Keeps a current stage')).toHaveLength(2);
    expect(list.getByText('New stage')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('stage-ai-goal'), 'Add a site visit');
    fireEvent.press(screen.getByTestId('stage-ai-suggest'));
    await waitFor(() => expect(calls(CrmAppSuggestLeadStagesDocument)).toHaveLength(2));
    expect(calls(CrmAppSuggestLeadStagesDocument)[1]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      goal: 'Add a site visit',
    });
    fireEvent.press(await screen.findByTestId('stage-ai-apply'));
    expect(screen.queryByTestId('stage-ai')).toBeNull();
    expect(rowName(1).getByText('Site visit')).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-row-3')).toBeNull();
    expect(
      within(screen.getByTestId('stages-notice')).getByText(
        'The suggestion is in the editor. Review it, then save.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('stages-unsaved')).toBeOnTheScreen();
    expect(calls(CrmAppSaveLeadStagesDocument)).toHaveLength(0);
  });

  it('says when the AI could not suggest, and closes without changing the list', async () => {
    let fail: (error: Error) => void = () => undefined;
    suggest = () => new Promise((_, reject) => (fail = reject));
    await open();
    fireEvent.press(screen.getByTestId('stages-ai'));
    fireEvent.press(screen.getByTestId('stage-ai-suggest'));
    expect(await screen.findByTestId('stage-ai-loading')).toBeOnTheScreen();
    expect(screen.getAllByText('Thinking…')).toHaveLength(2);
    await act(async () => fail(new ApiError('AI is busy', 503)));
    expect(screen.queryByTestId('stage-ai-loading')).toBeNull();
    expect(
      within(await screen.findByTestId('stage-ai-error')).getByText('AI is busy'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('stage-ai-apply')).toBeNull();
    fireEvent.press(screen.getByTestId('stage-ai-close'));
    expect(screen.queryByTestId('stage-ai')).toBeNull();
    expect(rowName(1).getByText('Visit')).toBeOnTheScreen();
  });

  it('falls back to its own words when the AI failure has none', async () => {
    suggest = () => Promise.reject(new Error(''));
    await open();
    fireEvent.press(screen.getByTestId('stages-ai'));
    fireEvent.press(screen.getByTestId('stage-ai-suggest'));
    const error = await screen.findByTestId('stage-ai-error');
    expect(within(error).getByText('AI could not suggest stages.')).toBeOnTheScreen();
  });
});

describe('lead types', () => {
  it('switches type straight away when nothing is unsaved, and ignores the type already open', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stages-type-VENUE_LEAD'));
    fireEvent.press(screen.getByTestId('stages-type-HOST_LEAD'));
    await waitFor(() => expect(reads()).toEqual(['VENUE_LEAD', 'HOST_LEAD']));
    expect(screen.queryByTestId('stages-leave')).toBeNull();
    expect(await screen.findByTestId('stage-row-3')).toBeOnTheScreen();
  });

  it('asks before leaving unsaved changes: Cancel stays, Discard switches', async () => {
    await open();
    fireEvent.press(screen.getByTestId('stage-down-0'));
    fireEvent.press(screen.getByTestId('stages-type-ECOMM_LEAD'));
    expect(screen.getByTestId('stages-leave')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('stages-leave-cancel'));
    expect(screen.queryByTestId('stages-leave')).toBeNull();
    expect(rowName(0).getByText('Visit')).toBeOnTheScreen();
    expect(reads()).toEqual(['VENUE_LEAD']);

    fireEvent.press(screen.getByTestId('stages-type-ECOMM_LEAD'));
    fireEvent.press(screen.getByTestId('stages-leave-confirm'));
    await waitFor(() => expect(reads()).toEqual(['VENUE_LEAD', 'ECOMM_LEAD']));
    expect(await screen.findByTestId('stage-row-3')).toBeOnTheScreen();
    expect(rowName(0).getByText('New')).toBeOnTheScreen();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
  });

  it('opens on the type the funnel sent', async () => {
    mockRoute.params = { leadType: 'CREATOR_LEAD' };
    read = () => STAGES.map((s) => (s.id === 'a' ? { ...s, probability: null } : s));
    await open();
    expect(reads()).toEqual(['CREATOR_LEAD']);
    // An open stage without a win chance shows only its day limit.
    expect(rowName(0).getByText('3 days')).toBeOnTheScreen();
  });
});
