/**
 * The member look (mWeb): a capital label over a plain card, the activity
 * trail as its own section and a round pencil in the heading.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { PodDetailsAppearanceContext } from '../src/appearance';
import PodDetailsHeader from '../src/PodDetailsPage/PodDetailsHeader';
import PodTimelineSection from '../src/PodTimelineSection';
import SectionCard from '../src/SectionCard';
import { NO_POD_ACTIONS } from '../src/PodDetailsPage';
import { mountSection, settle, testTheme } from './harness';

const member = (ui: React.ReactNode) => (
  <PodDetailsAppearanceContext.Provider value="member">{ui}</PodDetailsAppearanceContext.Provider>
);

const inTheme = (ui: React.ReactNode, mocks: readonly MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <ThemeProvider theme={testTheme}>{member(ui)}</ThemeProvider>
    </MockedProvider>,
  );

describe('member SectionCard', () => {
  it('writes the count after the title and keeps the action and the body', () => {
    inTheme(
      <SectionCard icon={<span>icon</span>} title="Hosts" badge={2} action={<button>act</button>} loading>
        <div>body</div>
      </SectionCard>,
    );
    expect(screen.getByRole('heading', { name: 'Hosts · 2' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('act')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
    expect(screen.queryByText('icon')).not.toBeInTheDocument();
  });

  it('titles a section with no count and shows no bar once loaded', () => {
    inTheme(<SectionCard icon={null} title="Club" empty="No club linked." />);
    expect(screen.getByRole('heading', { name: 'Club' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('No club linked.')).toBeInTheDocument();
  });
});

describe('member timeline', () => {
  it('names the activity trail as a section of its own', async () => {
    mountSection(member(<PodTimelineSection pod={{ id: 'p1', created_at: '2026-08-01T09:00:00.000Z' }} />));
    await settle();
    expect(screen.getByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
  });
});

describe('member header', () => {
  it('edits from a round pencil beside the title', () => {
    render(
      <ThemeProvider theme={testTheme}>
        <MemoryRouter initialEntries={['/pods/p1']}>
          <Routes>
            <Route
              path="/pods/p1"
              element={member(
                <PodDetailsHeader
                  pod={{ id: 'p1', pod_title: 'Run', is_deleted: false }}
                  backTo="/pods"
                  backLabel="Pods"
                  actions={NO_POD_ACTIONS}
                  editTo={(id) => `/pods/${id}/edit`}
                />,
              )}
            />
            <Route path="/pods/p1/edit" element={<div>pod-editor</div>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );
    const edit = screen.getByRole('button', { name: 'Edit pod' });
    expect(edit).not.toHaveTextContent('Edit pod');
    fireEvent.click(edit);
    expect(screen.getByText('pod-editor')).toBeInTheDocument();
  });
});
