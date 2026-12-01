import { useState } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { CrmAppAssignableUsersDocument } from '@/graphql/leadEditor';
import { STAFF_SEARCH_DEBOUNCE_MS, staffLabel, type StaffUser } from '@/hooks/useStaffSearch';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { AssigneePicker } from '../AssigneePicker';
import { OptionPicker } from '../OptionPicker';
import { RetryNote } from '../RetryNote';
import { TextField } from '../TextField';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const ASHA = { id: 'u1', name: 'Asha', email: 'asha@duncit.com' };
const RAVI = { id: 'u2', name: '', email: 'ravi@duncit.com' };

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ crmAssignableUsers: [ASHA, RAVI] });
});

function Assignee({
  userId = '',
  name = '',
  onChange,
}: Readonly<{ userId?: string; name?: string; onChange: (user: StaffUser | null) => void }>) {
  const [held, setHeld] = useState({ userId, name });
  return (
    <AssigneePicker
      label="Assigned To"
      userId={held.userId}
      name={held.name}
      onChange={(user) => {
        onChange(user);
        setHeld({ userId: user?.id ?? '', name: user ? staffLabel(user) : '' });
      }}
      testID="who"
    />
  );
}

describe('AssigneePicker', () => {
  it('reads nobody until it is opened, then offers the team with each email', async () => {
    const onChange = jest.fn();
    renderWithTheme(<Assignee onChange={onChange} />);
    expect(screen.getByLabelText('Assigned To: Unassigned')).toBeOnTheScreen();
    expect(request).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('who'));
    expect(await screen.findByLabelText('Asha, asha@duncit.com')).toBeOnTheScreen();
    // Nobody's name stored: the email is the name, and is not said twice.
    expect(screen.getByLabelText('ravi@duncit.com')).toBeOnTheScreen();
    expect(request).toHaveBeenCalledWith(CrmAppAssignableUsersDocument, {
      search: null,
      limit: 20,
    });
    fireEvent.press(screen.getByTestId('who-u2'));
    expect(onChange).toHaveBeenCalledWith(RAVI);
    expect(screen.getByLabelText('Assigned To: ravi@duncit.com')).toBeOnTheScreen();
    expect(screen.queryByTestId('who-search')).toBeNull();
  });

  it('searches the server by what is typed, once typing settles', async () => {
    jest.useFakeTimers();
    try {
      renderWithTheme(<Assignee onChange={jest.fn()} />);
      fireEvent.press(screen.getByTestId('who'));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      request.mockResolvedValue({ crmAssignableUsers: [ASHA] });
      fireEvent.changeText(screen.getByTestId('who-search'), 'as');
      fireEvent.changeText(screen.getByTestId('who-search'), 'asha@');
      expect(request).toHaveBeenCalledTimes(1);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(STAFF_SEARCH_DEBOUNCE_MS);
      });
      expect(request).toHaveBeenLastCalledWith(CrmAppAssignableUsersDocument, {
        search: 'asha@',
        limit: 20,
      });
      expect(request).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('who-u2')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps an assignee outside the results pickable, and unassigns', async () => {
    const onChange = jest.fn();
    renderWithTheme(<Assignee userId="u9" name="Meera" onChange={onChange} />);
    expect(screen.getByLabelText('Assigned To: Meera')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('who'));
    expect(await screen.findByTestId('who-u1')).toBeOnTheScreen();
    expect(screen.getByTestId('who-u9')).toBeChecked();
    fireEvent.press(screen.getByTestId('who-none'));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(screen.getByLabelText('Assigned To: Unassigned')).toBeOnTheScreen();
  });

  it('shows a name typed by hand until someone is picked', () => {
    renderWithTheme(<Assignee name="Old Owner" onChange={jest.fn()} />);
    expect(screen.getByLabelText('Assigned To: Old Owner')).toBeOnTheScreen();
    expect(screen.getByTestId('who-hint')).toHaveTextContent(
      'Currently "Old Owner" (typed by hand). Pick a team member to link the lead to them.',
    );
  });

  it('says when nobody matches, and when the team could not be read', async () => {
    request.mockResolvedValue({ crmAssignableUsers: [] });
    const { unmount } = renderWithTheme(<Assignee onChange={jest.fn()} />);
    fireEvent.press(screen.getByTestId('who'));
    expect(await screen.findByText('No CRM team member matches that name')).toBeOnTheScreen();
    unmount();

    request.mockRejectedValue(new Error('500'));
    renderWithTheme(<Assignee onChange={jest.fn()} />);
    fireEvent.press(screen.getByTestId('who'));
    expect(await screen.findByTestId('who-error')).toHaveTextContent(
      'The team list could not be loaded. Try again in a moment.',
    );
    expect(screen.getByTestId('who-none')).toBeOnTheScreen();
  });
});

describe('staffLabel', () => {
  it('is the name, else the email, else the id', () => {
    expect(staffLabel(ASHA)).toBe('Asha');
    expect(staffLabel(RAVI)).toBe('ravi@duncit.com');
    expect(staffLabel({ id: 'u3', name: '', email: null })).toBe('u3');
  });
});

describe('OptionPicker', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ];

  it('shows its placeholder, hint and required mark, and offers none', () => {
    const onChange = jest.fn();
    renderWithTheme(
      <OptionPicker
        label="Letter"
        value=""
        options={options}
        onChange={onChange}
        placeholder="Not set"
        noneLabel="None"
        hint="Pick a letter"
        required
        testID="letter"
      />,
    );
    expect(screen.getByText('Letter *')).toBeOnTheScreen();
    expect(screen.getByText('Pick a letter')).toBeOnTheScreen();
    expect(screen.getByText('Not set')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('letter'));
    expect(screen.getByTestId('letter-none')).toBeChecked();
    fireEvent.press(screen.getByTestId('letter-b'));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('says its error instead of the hint, and does not open while it is off', () => {
    renderWithTheme(
      <OptionPicker
        label="Letter"
        value="a"
        options={options}
        onChange={jest.fn()}
        hint="Pick a letter"
        error="Letter is required"
        disabled
        testID="letter"
      />,
    );
    expect(screen.getByTestId('letter-error')).toHaveTextContent('Letter is required');
    expect(screen.queryByText('Pick a letter')).toBeNull();
    fireEvent.press(screen.getByTestId('letter'));
    expect(screen.queryByTestId('letter-a')).toBeNull();
  });
});

describe('RetryNote', () => {
  it('is nothing without an error, and runs the read again', async () => {
    const onRetry = jest.fn(async () => undefined);
    const { rerender } = renderWithTheme(
      <RetryNote error={null} onRetry={onRetry} testID="note" />,
    );
    expect(screen.queryByTestId('note')).toBeNull();
    rerender(<RetryNote error="offline" onRetry={onRetry} testID="note" />);
    expect(screen.getByText('offline')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('note-retry'));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
  });
});

function Box({ required }: Readonly<{ required?: boolean }>) {
  const { control } = useForm<{ link: string }>({ defaultValues: { link: '' } });
  return (
    <TextField
      control={control}
      name="link"
      label="Link"
      keyboardType="url"
      maxLength={60}
      required={required}
      testID="link"
    />
  );
}

describe('TextField', () => {
  it('takes a longest length, types a link as it is, and marks a required box', () => {
    const { unmount } = renderWithTheme(<Box required />);
    expect(screen.getByTestId('link').props).toMatchObject({
      maxLength: 60,
      keyboardType: 'url',
      autoCapitalize: 'none',
    });
    expect(screen.getByText('Link *')).toBeOnTheScreen();
    unmount();
    renderWithTheme(<Box />);
    expect(screen.getByText('Link')).toBeOnTheScreen();
  });
});
