import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import LeadQualityTab from '@/components/lead-quality-tab/LeadQualityTab';
import { PREVIEW_LEAD_QUALITY, RECALCULATE_LEAD_QUALITY, type LeadQualityDetails } from '@/api/leadQuality.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { LEAD_ID, details, historyMock, qualityMock, qualityVars } from './fixtures';

/**
 * Lead Quality V2 on the Quality Score tab: deep verification and its
 * Instagram findings, diagnostics that keep API trouble apart from the lead,
 * each piece of evidence's provenance, and a preview that saves nothing.
 */

const renderTab = (mocks: MockedResponse[]) => renderWithApollo(<LeadQualityTab entity="VENUE_LEAD" leadId={LEAD_ID} />, mocks);

const ownEvents = { signal: 'OWN_EVENTS', status: 'FOUND', kind: 'INFERENCE', summary: '3 of the last 25 posts announce events the account itself organised.', source_urls: ['https://www.instagram.com/reel/own1/'], confidence: 'MEDIUM', method: 'RULES', related_checks: ['INSTAGRAM_EVENT_POSTS' as const] };
const promotions = { signal: 'EVENT_PROMOTIONS', status: 'REVIEW', kind: 'INFERENCE', summary: '2 posts promote events credited to other organisers.', source_urls: [], confidence: 'MEDIUM', method: 'RULES', related_checks: [] };

const withEvidence = (over: Partial<LeadQualityDetails['evidence'][number]>, key = 'instagram.profile'): LeadQualityDetails => {
  const base = details();
  return { ...base, evidence: base.evidence.map((e) => (e.item_key === key ? { ...e, ...over } : e)) };
};

const preview = (over: Record<string, unknown> = {}) => ({
  lead_id: LEAD_ID,
  config_version: 3,
  uses_draft: false,
  score_delta: 10,
  before: { score: 70, classification_label: 'Good', qualification: 'PENDING_VERIFICATION', potential_score: 80 },
  after: { score: 80, classification_label: 'Excellent', qualification: 'QUALIFIED', potential_score: 80 },
  changes: [
    { item_key: 'instagram.followers', name: 'Followers', points: 10, status_before: 'PENDING', status_after: 'VERIFIED', evidence: '@grandhall has 1500 followers (needs 1000).', source_url: 'https://instagram.com/grandhall' },
  ],
  skipped_checks: [],
  diagnostics: [],
  ...over,
});

const previewMock = (use_draft: boolean, answer: Record<string, unknown> | Error): MockedResponse => ({
  request: { query: PREVIEW_LEAD_QUALITY, variables: { ...qualityVars, external: false, use_draft } },
  ...(answer instanceof Error ? { error: answer } : { result: { data: { previewCrmLeadQuality: answer } } }),
});

describe('LeadQualityTab — Lead Quality V2', () => {
  it('runs a deep verification and shows the Instagram findings it kept', async () => {
    const answer = vi.fn(() => ({
      data: { recalculateCrmLeadQuality: { skipped_checks: [], details: details({ findings: [ownEvents, promotions], intel_checked_at: '2026-11-29T07:00:00.000Z' }) } },
    }));
    renderTab([qualityMock(details()), historyMock([]), { request: { query: RECALCULATE_LEAD_QUALITY, variables: { ...qualityVars, external: true, deep: true } }, result: answer }]);

    expect(await screen.findByText('Run a deep verification to read the lead’s Instagram.')).toBeInTheDocument();
    const deep = screen.getByRole('button', { name: 'Deep verification' });
    expect(deep).toHaveAccessibleDescription('Reads the lead’s Instagram again with more posts and keeps what it shows. Uses Instagram API quota.');
    fireEvent.click(deep);

    const own = await screen.findByTestId('lead-quality-finding-OWN_EVENTS');
    expect(answer).toHaveBeenCalledTimes(1);
    expect(own).toHaveTextContent('Own events');
    expect(own).toHaveTextContent('Found');
    expect(own).toHaveTextContent('Inference');
    expect(within(own).getByRole('link', { name: /reel\/own1/ })).toHaveAttribute('href', 'https://www.instagram.com/reel/own1/');
    expect(screen.getByTestId('lead-quality-finding-EVENT_PROMOTIONS')).toHaveTextContent('Needs a look');
    expect(screen.getByText(/^Instagram last read /)).toBeInTheDocument();
  });

  it('keeps API trouble apart from what the last check noticed about the evidence', async () => {
    renderTab([
      qualityMock(
        details({
          diagnostics: [
            { code: 'RATE_LIMITED', message: 'Meta is limiting reads.', retryable: true, provider: 'INSTAGRAM_BUSINESS_DISCOVERY', at: '2026-11-29T07:00:00.000Z' },
            { code: 'CONFLICTING_EVIDENCE', message: 'Sources disagree.', retryable: false, provider: 'INSTAGRAM_BUSINESS_DISCOVERY', at: '2026-11-29T07:00:00.000Z' },
          ],
        })
      ),
      historyMock([]),
    ]);

    const api = await screen.findByTestId('lead-quality-diagnostics-api');
    expect(api).toHaveTextContent('Instagram could not be read — this says nothing about the lead');
    expect(api).toHaveTextContent('Instagram is limiting reads for now; earlier evidence is kept');
    expect(api).not.toHaveTextContent('Sources disagree.');
    expect(screen.getByTestId('lead-quality-diagnostics-evidence')).toHaveTextContent('An automatic check disagrees with a recorded decision — Sources disagree.');
    expect(screen.getByTestId('lead-quality-completeness')).toHaveTextContent('80% of the items decided');
  });

  it('shows how each piece of evidence was reached, whether it is still fresh, further sources and a disagreeing check', async () => {
    const value = withEvidence({
      method: 'API_METRIC',
      confidence: 'HIGH',
      provider: 'INSTAGRAM_BUSINESS_DISCOVERY',
      expires_at: '2020-01-01T00:00:00.000Z',
      sources: ['https://instagram.com/grandhall', 'https://www.instagram.com/p/second/'],
    });
    const conflicted = { ...value, evidence: value.evidence.map((e) => (e.item_key === 'website.booking' ? { ...e, conflict: 'The automatic check now says VERIFIED: the site books online' } : e)) };
    renderTab([qualityMock(conflicted), historyMock([])]);

    fireEvent.click(await screen.findByRole('button', { name: 'Show the items of Instagram presence' }));
    const profile = screen.getByTestId('lead-quality-item-instagram.profile');
    expect(profile).toHaveTextContent('Figure from the API · High confidence');
    expect(within(profile).getByTestId('lead-quality-freshness-instagram.profile')).toHaveTextContent(/^Out of date since /);
    expect(within(profile).getByRole('link', { name: /p\/second/ })).toHaveAttribute('href', 'https://www.instagram.com/p/second/');

    fireEvent.click(screen.getByRole('button', { name: 'Show the items of Website' }));
    expect(screen.getByTestId('lead-quality-conflict-website.booking')).toHaveTextContent('An automatic check disagrees — The automatic check now says VERIFIED: the site books online');
  });

  it('previews a recheck without saving it, and again with the draft scoring model', async () => {
    renderTab([qualityMock(details()), historyMock([]), previewMock(false, preview()), previewMock(true, preview({ uses_draft: true, score_delta: 0, after: preview().before, changes: [] }))]);

    fireEvent.click(await screen.findByRole('button', { name: 'Preview changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'What a recheck would change' });
    const result = await within(dialog).findByTestId('lead-quality-preview-result');
    expect(result).toHaveTextContent('Score 70 → 80 (+10)');
    expect(within(result).getByTestId('lead-quality-preview-change-instagram.followers')).toHaveTextContent('Followers: Pending → Verified');
    expect(result).toHaveTextContent('Nothing has been saved. Recalculate or reverify to apply it.');

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Score with the draft scoring model' }));
    expect(await within(dialog).findByText('Nothing would change.')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The tab still shows the stored score: a preview never replaces it.
    expect(screen.getByRole('img', { name: 'Quality score 70 out of 100, Good' })).toBeInTheDocument();
  });

  it('says why a preview could not be worked out', async () => {
    renderTab([qualityMock(details()), historyMock([]), previewMock(false, new Error('Lead not found'))]);

    fireEvent.click(await screen.findByRole('button', { name: 'Preview changes' }));
    expect(await screen.findByTestId('lead-quality-preview-error')).toHaveTextContent('The preview could not be worked out: Lead not found');
  });
});
