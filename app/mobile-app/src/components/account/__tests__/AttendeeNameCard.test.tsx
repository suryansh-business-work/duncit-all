import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { AttendeeNameCard } from '@/components/account/AttendeeNameCard';
import { MyAttendeeNameDisplayDocument, SetMyAttendeeNameDisplayDocument } from '@/graphql/privacy';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const checked = (choice: string) =>
  screen.getByTestId(`attendee-name-${choice}`).props['aria-checked'];

/** Answers the read with `stored`, and the write with `write`. */
function serve(
  stored: string | null,
  write: () => Promise<unknown> = async () => ({ setMyAttendeeNameDisplay: 'FULL_NAME' }),
) {
  mockRequest.mockImplementation((document: unknown) =>
    document === MyAttendeeNameDisplayDocument
      ? Promise.resolve({ myAttendeeNameDisplay: stored })
      : write(),
  );
}

beforeEach(() => mockRequest.mockReset());

describe('AttendeeNameCard', () => {
  it('starts on first name for somebody who never chose, and shows the saved choice', async () => {
    serve('ANONYMOUS');
    renderWithProviders(<AttendeeNameCard />);
    expect(screen.getByText('Your name in club WhatsApp groups')).toBeTruthy();
    expect(checked('FIRST_NAME')).toBe(true);
    await waitFor(() => expect(checked('ANONYMOUS')).toBe(true));
  });

  it('reads and saves as the signed-in person, in the server’s own words', async () => {
    // Production logged "Not authenticated" on every read and save: both calls
    // went out without the token. They must ask the client to attach it.
    serve('FIRST_NAME');
    renderWithProviders(<AttendeeNameCard />);
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(MyAttendeeNameDisplayDocument, undefined, {
        auth: true,
      }),
    );
    fireEvent.press(screen.getByTestId('attendee-name-FULL_NAME'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        SetMyAttendeeNameDisplayDocument,
        { display: 'FULL_NAME' },
        { auth: true },
      ),
    );
    expect(checked('FULL_NAME')).toBe(true);
  });
  it('goes back to what was saved, and says so, when the save fails', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    serve('FIRST_NAME', () => Promise.reject(new Error('offline')));
    renderWithProviders(<AttendeeNameCard />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByTestId('attendee-name-ANONYMOUS'));
    expect(await screen.findByText('Your choice could not be saved. Try again.')).toBeTruthy();
    expect(checked('FIRST_NAME')).toBe(true);
    expect(error).toHaveBeenCalledWith(
      'AttendeeNameCard',
      'save',
      expect.objectContaining({ error: expect.any(Error) }),
    );
    error.mockRestore();
  });

  it('keeps the default and logs when it cannot read the choice, and ignores a tap on the current one', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<AttendeeNameCard />);
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('AttendeeNameCard', 'load', expect.anything()),
    );
    fireEvent.press(screen.getByTestId('attendee-name-FIRST_NAME'));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});
