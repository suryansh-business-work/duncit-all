import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { describe, expect, it, vi } from 'vitest';
import AttendeeNameCard, { MY_ATTENDEE_NAME_DISPLAY, SET_MY_ATTENDEE_NAME_DISPLAY } from '../AttendeeNameCard';

const mine = (display: string | null): MockedResponse => ({ request: { query: MY_ATTENDEE_NAME_DISPLAY }, result: { data: { myAttendeeNameDisplay: display } }, maxUsageCount: 3 });
const show = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <AttendeeNameCard />
    </MockedProvider>,
  );

describe('AttendeeNameCard', () => {
  it('starts on first name for somebody who never chose', async () => {
    show([mine(null)]);
    expect(screen.getByText('Your name in club WhatsApp groups')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('attendee-name-FIRST_NAME').querySelector('input')).toBeChecked());
  });

  it('saves a new choice', async () => {
    const save = vi.fn(() => ({ data: { setMyAttendeeNameDisplay: 'ANONYMOUS' } }));
    show([mine('FULL_NAME'), { request: { query: SET_MY_ATTENDEE_NAME_DISPLAY, variables: { display: 'ANONYMOUS' } }, result: save }]);
    await waitFor(() => expect(screen.getByTestId('attendee-name-FULL_NAME').querySelector('input')).toBeChecked());
    fireEvent.click(screen.getByLabelText('Don’t show my name (counted as Guest)'));
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it('says when the choice could not be saved', async () => {
    show([mine('FIRST_NAME'), { request: { query: SET_MY_ATTENDEE_NAME_DISPLAY, variables: { display: 'FULL_NAME' } }, result: { errors: [new GraphQLError('down')] } }]);
    await waitFor(() => expect(screen.getByTestId('attendee-name-FIRST_NAME').querySelector('input')).toBeChecked());
    fireEvent.click(screen.getByLabelText('Full name'));
    expect(await screen.findByText('Your choice could not be saved. Try again.')).toBeInTheDocument();
  });
});
