import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import TutorialStatsCard from '../../src/pages/tutorials/TutorialStatsCard';
import TutorialSettingsPage from '../../src/pages/tutorials/settings/TutorialSettingsPage';
import TutorialInsightsPage from '../../src/pages/tutorials/insights/TutorialInsightsPage';
import VideoRulesLine from '../../src/pages/tutorials/tutorial-form/VideoRulesLine';
import { TUTORIAL_INSIGHTS, TUTORIAL_SETTINGS, TUTORIAL_STATS } from '../../src/pages/tutorials/queries';
import { renderWithProviders } from '../testkit';
import { optionsMock, statsMock } from '../mocks/learnings.mock';

/**
 * An answer that carries nothing (the field comes back empty) leaves the
 * Learnings screens quiet: no spinner left turning, no error claimed, no crash
 * on a missing object.
 */
const emptyAnswer = (query: MockedResponse['request']['query'], field: string, anyVariables = false): MockedResponse => ({
  request: { query, ...(anyVariables ? { variables: () => true } : {}) },
  result: { data: { [field]: null } },
  maxUsageCount: 20,
});

const settled = () => waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());

describe('Learnings screens given an empty answer', () => {
  it('the stats card shows nothing at all once the answer is in', async () => {
    const { container } = renderWithProviders(<TutorialStatsCard />, { mocks: [emptyAnswer(TUTORIAL_STATS, 'tutorialStats')] });
    await waitFor(() => expect(container.querySelector('.MuiSkeleton-root')).toBeNull());
    expect(screen.queryByText('Members who watched')).toBeNull();
    expect(screen.queryByText("Couldn't load learning stats.")).toBeNull();
  });

  it('the stats card shows the figures when they are there', async () => {
    renderWithProviders(<TutorialStatsCard />, { mocks: [statsMock()] });
    expect(await screen.findByText('Members who watched')).toBeInTheDocument();
    expect(screen.getByText('Total views')).toBeInTheDocument();
  });

  it('the settings page keeps its heading and offers no form to save', async () => {
    renderWithProviders(<TutorialSettingsPage />, { mocks: [emptyAnswer(TUTORIAL_SETTINGS, 'tutorialSettings')] });
    expect(await screen.findByText('Learning settings')).toBeInTheDocument();
    await settled();
    expect(screen.queryByTestId('tutorial-settings-form')).toBeNull();
    expect(screen.queryByText("Couldn't load the settings.")).toBeNull();
  });

  it('the insights page keeps its heading and draws no figures', async () => {
    renderWithProviders(<TutorialInsightsPage />, {
      mocks: [emptyAnswer(TUTORIAL_INSIGHTS, 'tutorialInsights', true), optionsMock()],
    });
    expect(await screen.findByText('Learning insights')).toBeInTheDocument();
    await settled();
    expect(screen.queryByTestId('tutorial-insights-kpis')).toBeNull();
    expect(screen.queryByText("Couldn't load the insights.")).toBeNull();
  });

  it('the video rules line states no limits before the settings are known', () => {
    const { container } = render(
      <MemoryRouter>
        <VideoRulesLine settings={null} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('tutorial-video-rules')).toBeNull();
  });
});
