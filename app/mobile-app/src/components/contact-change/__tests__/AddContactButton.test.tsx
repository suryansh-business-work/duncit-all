import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AddContactButton } from '@/components/contact-change/AddContactButton';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore, type MeData } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: () => false }));
jest.mock('@/hooks/useSignupContactCheck', () => ({ useSignupPhoneCheck: () => 'FREE' }));

const mockedRequest = graphqlRequest as jest.Mock;
const refetch = jest.fn().mockResolvedValue(undefined);

const signedInAs = (me: Record<string, unknown>) =>
  useMeStore.setState({ data: { me: me as unknown as MeData['me'] }, refetch });

const lastVariables = () => mockedRequest.mock.calls.at(-1)?.[1];

beforeEach(() => {
  mockedRequest.mockReset().mockResolvedValue({
    requestEmailChangeOtp: {},
    requestContactPhoneChangeOtp: {},
  });
  refetch.mockClear();
});

describe('AddContactButton', () => {
  it('adds and proves an email for an account that joined with a number', async () => {
    signedInAs({ email: '', whatsapp_number: '9876543210', whatsapp_extension: '+91' });
    const onAdded = jest.fn();
    renderWithProviders(
      <AddContactButton channel="EMAIL" label="Add" testID="add" onAdded={onAdded} />,
    );
    expect(screen.queryByTestId('change-contact-sheet')).toBeNull();

    fireEvent.press(screen.getByTestId('add'));
    fireEvent.changeText(screen.getByTestId('field-email'), 'riya@duncit.com');
    await waitFor(() => expect(screen.getByTestId('contact-change-send')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-send'));
    fireEvent.changeText(await screen.findByTestId('field-otp'), '123456');
    await waitFor(() => expect(screen.getByTestId('contact-change-verify')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-verify'));

    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    expect(lastVariables()).toEqual({ email: 'riya@duncit.com', otp: '123456' });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('adds and proves a WhatsApp number for an account that has none', async () => {
    signedInAs({ email: 'riya@duncit.com' });
    renderWithProviders(<AddContactButton channel="WHATSAPP" label="Add" testID="add" />);

    fireEvent.press(screen.getByTestId('add'));
    fireEvent.changeText(screen.getByTestId('field-number'), '9876543210');
    await waitFor(() => expect(screen.getByTestId('contact-change-send')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-send'));
    fireEvent.changeText(await screen.findByTestId('field-otp'), '654321');
    await waitFor(() => expect(screen.getByTestId('contact-change-verify')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-verify'));

    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
    expect(lastVariables()).toMatchObject({ ext: '+91', num: '9876543210', otp: '654321' });
  });

  it('closes without storing anything when the sheet is dismissed', async () => {
    signedInAs({ email: '' });
    renderWithProviders(<AddContactButton channel="EMAIL" label="Add" testID="add" />);
    fireEvent.press(screen.getByTestId('add'));
    fireEvent.press(screen.getByTestId('change-contact-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('change-contact-sheet')).toBeNull());
    expect(mockedRequest).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });
});
