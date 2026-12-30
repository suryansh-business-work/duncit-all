import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { DuncitLocalizationProvider } from '@duncit/app-settings';
import { ConfirmProvider } from '@duncit/dialogs';
import HistoryDrawer from '../HistoryDrawer';
import { ASK_DUNCIT_CONVERSATIONS } from '../queries';

it('searches the chats once typing pauses, not on every letter', async () => {
  const searches: (string | null)[] = [];
  const answer = {
    request: {
      query: ASK_DUNCIT_CONVERSATIONS,
      variables: (variables: { search: string | null }) => {
        searches.push(variables.search);
        return true;
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: ({ search }: { search: string | null }) => ({
      data: {
        askDuncitConversations: {
          items: [{ id: 'c1', title: search ? `Found ${search}` : 'Every chat', role_key: 'USER', status: 'OPEN', last_message_at: null }],
          has_more: false,
        },
      },
    }),
  };
  render(
    <MockedProvider mocks={[answer] as never}>
      <MemoryRouter>
        <DuncitLocalizationProvider>
          <ConfirmProvider>
            <HistoryDrawer open activeId={null} showMemory={false} onClose={vi.fn()} />
          </ConfirmProvider>
        </DuncitLocalizationProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
  expect(await screen.findByText('Every chat')).toBeInTheDocument();
  for (const value of ['y', 'yo', ' yoga ']) fireEvent.change(screen.getByRole('textbox'), { target: { value } });
  expect(await screen.findByText('Found yoga')).toBeInTheDocument();
  await waitFor(() => expect(new Set(searches)).toEqual(new Set([null, 'yoga'])));
});
