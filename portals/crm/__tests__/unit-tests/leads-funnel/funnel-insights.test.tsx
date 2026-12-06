import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import FunnelInsightsCard from '@/pages/leads-funnel/FunnelInsightsCard';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { insightFixture, insightsMock } from './fixtures';

const INPUT = { entity_type: 'HOST_LEAD' as const, city: 'Pune' };

describe('Funnel AI insights card', () => {
  it('asks only when pressed, for the funnel’s own filters, and shows summary, bottleneck, actions and risks', async () => {
    renderWithApollo(<FunnelInsightsCard input={INPUT} />, [{ ...insightsMock(INPUT, { data: { crmLeadFunnelInsights: insightFixture() } }), delay: 30 }]);
    expect(screen.getByText(/AI reads this funnel’s numbers/)).toBeInTheDocument();
    expect(screen.queryByTestId('funnel-ai-result')).toBeNull();

    fireEvent.click(screen.getByTestId('funnel-ai-ask'));
    // The mutation's loading state renders inside the click's act(), so read it
    // synchronously: polling with findBy races the 30 ms reply on a busy runner.
    expect(screen.getByText('Reading the funnel…')).toBeInTheDocument();
    expect(screen.getByTestId('funnel-ai-ask')).toBeDisabled();

    const result = await screen.findByTestId('funnel-ai-result');
    expect(result).toHaveTextContent('Most leads stall between Contacted and Proposal.');
    expect(within(result).getByTestId('funnel-ai-bottleneck')).toHaveTextContent('Bottleneck: Proposal');
    expect(within(result).getByText('High')).toBeInTheDocument();
    expect(within(result).getByText('Low')).toBeInTheDocument();
    expect(result).toHaveTextContent('Send proposals within two days');
    expect(result).toHaveTextContent('Seven leads were lost at Proposal this month.');
    expect(result).toHaveTextContent(/Made /);
    expect(result).toHaveTextContent('AI can be wrong. Check the numbers before you act on it.');
    expect(screen.getByTestId('funnel-ai-ask')).toHaveTextContent('Ask again');
  });

  it('leaves out the bottleneck, actions and risks when the AI has none', async () => {
    const bare = insightFixture({ bottleneck: null, actions: [], risks: [] });
    renderWithApollo(<FunnelInsightsCard input={INPUT} />, [insightsMock(INPUT, { data: { crmLeadFunnelInsights: bare } })]);
    fireEvent.click(screen.getByTestId('funnel-ai-ask'));

    const result = await screen.findByTestId('funnel-ai-result');
    expect(result).toHaveTextContent('Most leads stall');
    expect(screen.queryByTestId('funnel-ai-bottleneck')).toBeNull();
    expect(screen.queryByText('Next actions')).toBeNull();
    expect(screen.queryByText('Watch out for')).toBeNull();
  });

  it('shows the server’s reason when the AI could not read the funnel', async () => {
    renderWithApollo(<FunnelInsightsCard input={INPUT} />, [insightsMock(INPUT, { errors: [new GraphQLError('Your AI limit for this month is used up.')] })]);
    fireEvent.click(screen.getByTestId('funnel-ai-ask'));

    const alert = await screen.findByTestId('funnel-ai-error');
    expect(alert).toHaveTextContent('The AI insights could not be made.');
    expect(alert).toHaveTextContent('Your AI limit for this month is used up.');
    expect(screen.queryByTestId('funnel-ai-result')).toBeNull();
  });
});
