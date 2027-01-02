import type { DocumentNode, OperationDefinitionNode } from 'graphql';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { GrievanceScreen } from '@/screens/GrievanceScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: undefined }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
let mockTickets: { rows: { ticket_no: string; title: string }[]; isLoading: boolean };
jest.mock('@/hooks/useUnifiedTickets', () => ({ useUnifiedTickets: () => mockTickets }));

const request = graphqlRequest as unknown as jest.Mock;
const nameOf = (document: DocumentNode) =>
  (document.definitions[0] as OperationDefinitionNode).name?.value ?? '';
const sentTo = (operation: string) =>
  request.mock.calls.filter(([document]) => nameOf(document) === operation);

const GRIEVANCE = {
  grievance_no: 'GRV-1',
  subject: 'Late refund',
  status: 'IN_REVIEW',
  resolution: '',
  created_at: '2026-12-05T06:00:00.000Z',
  redress_due_at: '2026-12-20T06:00:00.000Z',
};
/** What each operation answers; an Error is a failed request. */
let answers: Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  mockTickets = { rows: [{ ticket_no: 'ST-1', title: 'Refund' }], isLoading: false };
  answers = {
    GrievanceOfficer: {
      grievanceOfficer: { name: 'Asha', designation: 'Officer', email: '', phone: '', address: '' },
    },
    LegalInfo: { legalInfo: { legal_name: 'Duncit Co' } },
    MyGrievances: { myGrievances: [] },
    SubmitGrievance: { submitGrievance: { id: 'g1', grievance_no: 'GRV-77', status: 'RECEIVED' } },
  };
  request.mockImplementation((document: DocumentNode) => {
    const answer = answers[nameOf(document)];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer ?? {});
  });
  useMeStore.setState({ data: undefined } as never);
});

const type = (field: string, value: string) =>
  fireEvent.changeText(screen.getByTestId(`grievance-${field}`), value);
const fill = () => {
  type('name', 'Riya Sharma');
  type('email', 'riya@example.test');
  type('phone', '+919000000001');
  type('subject', 'Refund');
  type('description', 'Not received');
};

describe('GrievanceScreen', () => {
  it('publishes the officer and the company, and says what happens next', async () => {
    renderWithProviders(<GrievanceScreen />);
    expect(await screen.findByText('Asha')).toBeOnTheScreen();
    expect(await screen.findByText('Duncit Co')).toBeOnTheScreen();
    expect(screen.getByText('We decide it within 15 days')).toBeOnTheScreen();
    expect(screen.getByTestId('grievance-helpline')).toHaveTextContent(/1915/);
    expect(screen.queryByTestId('my-grievances')).toBeNull();
    expect(screen.queryByTestId('grievance-audit')).toBeNull();
  });

  it('publishes the dark-pattern certificate while the audit is current', async () => {
    answers.LegalInfo = {
      legalInfo: {
        legal_name: 'Duncit Co',
        dark_pattern_audit: { audited_on: '2026-12-31', certified_by: 'Asha Rao', current: true },
      },
    };
    renderWithProviders(<GrievanceScreen />);
    const certificate = await screen.findByTestId('grievance-audit');
    expect(certificate).toHaveTextContent(/Duncit Co was audited for dark patterns on/);
    expect(certificate).toHaveTextContent(/Certified by Asha Rao/);
  });

  it('gives an open grievance its deadline and a closed one its answer', async () => {
    answers.MyGrievances = {
      myGrievances: [
        GRIEVANCE,
        { ...GRIEVANCE, grievance_no: 'GRV-2', status: 'RESOLVED', resolution: 'Refunded in full' },
      ],
    };
    renderWithProviders(<GrievanceScreen />);
    expect(await screen.findByTestId('my-grievance-GRV-1')).toHaveTextContent(
      /Being looked into.*You will have an answer by .*20/,
    );
    expect(screen.getByTestId('my-grievance-GRV-2')).toHaveTextContent(/Refunded in full/);
  });

  it('keeps the form working when nothing else can be read', async () => {
    answers = {
      ...answers,
      GrievanceOfficer: new Error('down'),
      LegalInfo: new Error('down'),
      MyGrievances: new Error('down'),
    };
    renderWithProviders(<GrievanceScreen />);
    await waitFor(() => expect(sentTo('MyGrievances')).toHaveLength(1));
    expect(screen.getByTestId('grievance-officer')).toHaveTextContent(/published here shortly/);
    expect(screen.getByTestId('grievance-company')).toHaveTextContent(/published here shortly/);
    expect(screen.getByTestId('grievance-form')).toBeOnTheScreen();
  });

  it('ignores an answer that arrives after the screen has gone', async () => {
    let settle: (data: unknown) => void = () => undefined;
    request.mockImplementation(() => new Promise((resolve) => (settle = resolve)));
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = renderWithProviders(<GrievanceScreen />);
    unmount();
    settle({ myGrievances: [GRIEVANCE] });
    await Promise.resolve();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('pins Submit to the foot of the screen, outside the form card', async () => {
    renderWithProviders(<GrievanceScreen />);
    const submit = await screen.findByTestId('grievance-submit');
    expect(screen.getByTestId('grievance-send-bar')).toContainElement(submit);
    expect(screen.getByTestId('grievance-form')).not.toContainElement(submit);
  });

  it('files a grievance with no support ticket, and reads the list again', async () => {
    mockTickets = { rows: [], isLoading: false };
    renderWithProviders(<GrievanceScreen />);
    expect(screen.queryByTestId('grievance-support_ticket_ref')).toBeNull();
    fill();
    fireEvent.press(screen.getByTestId('grievance-submit'));
    expect(await screen.findByTestId('grievance-reference')).toHaveTextContent('GRV-77');
    expect(sentTo('SubmitGrievance')[0]?.[1]).toEqual({
      input: expect.objectContaining({ support_ticket_ref: '', subject: 'Refund', source: 'APP' }),
    });
    await waitFor(() => expect(sentTo('MyGrievances')).toHaveLength(2));

    fireEvent.press(screen.getByTestId('grievance-raise-another'));
    expect(screen.getByTestId('grievance-form')).toBeOnTheScreen();
  });

  it('lets a chosen support ticket be taken back', async () => {
    renderWithProviders(<GrievanceScreen />);
    const picker = () => screen.getByTestId('grievance-support_ticket_ref');
    fireEvent.press(picker());
    fireEvent.press(screen.getByTestId('grievance-ticket-option-ST-1'));
    await waitFor(() => expect(picker()).toHaveTextContent(/ST-1 · Refund/));
    expect(screen.queryByTestId('grievance-support_ticket_ref-options')).toBeNull();
    fireEvent.press(picker());
    fireEvent.press(screen.getByTestId('grievance-ticket-option-none'));
    await waitFor(() => expect(picker()).toHaveTextContent(/No support ticket/));
  });

  it('fills in the account details and shows why a grievance was refused', async () => {
    useMeStore.setState({
      data: {
        me: {
          full_name: 'Riya Sharma',
          email: 'riya@example.test',
          phone_extension: '+91',
          phone_number: '9000000001',
        },
      },
    } as never);
    answers.SubmitGrievance = new Error('The desk is closed');
    renderWithProviders(<GrievanceScreen />);
    await waitFor(() =>
      expect(screen.getByTestId('grievance-name').props.value).toBe('Riya Sharma'),
    );
    type('subject', 'Refund');
    type('description', 'Not received');
    fireEvent.press(screen.getByTestId('grievance-submit'));
    expect(await screen.findByTestId('grievance-error')).toHaveTextContent('The desk is closed');
  });

  it('shuts the button while sending, and has words of its own for a failure that brings none', async () => {
    let refuse: (reason: unknown) => void = () => undefined;
    renderWithProviders(<GrievanceScreen />);
    await screen.findByText('Asha');
    fill();
    request.mockImplementation(() => new Promise((_resolve, reject) => (refuse = reject)));
    fireEvent.press(screen.getByTestId('grievance-submit'));
    expect(await screen.findByText('Submitting…')).toBeOnTheScreen();
    refuse('offline');
    expect(await screen.findByTestId('grievance-error')).toHaveTextContent(
      /could not submit your grievance/,
    );
  });

  it('refuses a too long ticket reference and a missing subject', async () => {
    mockTickets = { rows: [{ ticket_no: 'S'.repeat(61), title: '' }], isLoading: false };
    renderWithProviders(<GrievanceScreen />);
    fireEvent.press(screen.getByTestId('grievance-support_ticket_ref'));
    fireEvent.press(screen.getByTestId(`grievance-ticket-option-${'S'.repeat(61)}`));
    fireEvent.press(screen.getByTestId('grievance-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('grievance-support_ticket_ref-caption')).toHaveTextContent(
        'Support ticket is too long',
      ),
    );
    expect(screen.getByTestId('grievance-subject-error')).toHaveTextContent('Subject is required');
    expect(sentTo('SubmitGrievance')).toHaveLength(0);
  });
});
