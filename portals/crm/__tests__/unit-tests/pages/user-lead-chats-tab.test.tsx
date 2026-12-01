import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SOCIAL_CHAT_HISTORY } from '@/components/social-chats/socialChats.gql';
import { WA_PROFILE_PICTURE } from '@/components/wa-shared/waOps.gql';
import UserLeadDetailPage from '@/pages/user-leads/UserLeadDetailPage';
import { WA_LEAD_DETAIL } from '@/pages/user-leads/waLeads.gql';
import { leadDetail } from '../fixtures/waLeads';
import { renderWithApollo } from '../helpers/renderWithApollo';

describe('a WhatsApp lead’s Chats tab', () => {
  it('is the last tab and asks for the lead’s own social chats', async () => {
    renderWithApollo(
      <UserLeadDetailPage />,
      [
        { request: { query: WA_LEAD_DETAIL, variables: { id: 'l1' } }, maxUsageCount: 3, result: { data: { waUserLead: { __typename: 'WaUserLead', ...leadDetail() } } } },
        { request: { query: WA_PROFILE_PICTURE, variables: () => true }, maxUsageCount: 3, result: { data: { waProfilePicture: null } } },
        { request: { query: SOCIAL_CHAT_HISTORY, variables: { subject: 'WA_LEAD', id: 'l1' } }, result: { data: { socialChatHistory: [] } } },
      ],
      { route: '/user-leads/l1?selectedtab=chats', path: '/user-leads/:id' },
    );
    expect(await screen.findByTestId('social-chats-empty')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').at(-1)).toHaveTextContent('Chats');
  });
});
