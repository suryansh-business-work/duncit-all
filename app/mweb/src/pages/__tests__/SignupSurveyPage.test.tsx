/** The interests survey after sign-up: it saves, it can be left for later, and either way the person lands where they were going. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { opLink, type OpHandler } from '../../__tests__/op-link';
import SignupSurveyPage from '../SignupSurveyPage';

// The code form has its own test; what matters here is that it is offered.
vi.mock('../profile-page/email-verification-form', () => ({
  default: (props: { email: string; autoSend?: boolean; onVerified: () => void }) => (
    <button type="button" data-testid="code-form" data-auto={String(props.autoSend)} onClick={props.onVerified}>
      {props.email}
    </button>
  ),
}));

vi.mock('../../components/AuthPodBanner', () => ({ default: () => null }));

const category = (id: string, parent_id: string | null, is_active = true) => ({ __typename: 'Category', id, name: id, icon: null, parent_id, level: 1, is_active, sort_order: 0 });
const survey = {
  me: { __typename: 'User', user_id: 'u1', interest_category_ids: ['super'], onboarding_survey_completed: false },
  categoryTree: [category('super', null), category('art', 'super'), category('music', 'super'), category('dance', 'super'), category('old', 'super', false)],
};
const Landing = () => <div data-testid="landed">{useLocation().pathname}</div>;

function mount(over: Record<string, OpHandler> = {}, from = '/signup-survey?redirect=%2Fbooking%2F7', state?: unknown) {
  const save = vi.fn((_vars: unknown) => ({ updateMyInterests: { __typename: 'User', user_id: 'u1', interest_category_ids: [], onboarding_survey_completed: true } }));
  const ops = opLink({ SurveyData: () => survey, SignupSurveyData: () => survey, SaveInterests: save, UpdateMyInterests: save, ...over });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter initialEntries={[state ? { pathname: from, state } : from]}>
        <Routes>
          <Route path="/signup-survey" element={<SignupSurveyPage />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
  return save;
}

describe('SignupSurveyPage', () => {
  it('tells a brand-new account what is being set up, then asks it to verify its address', async () => {
    mount({}, '/signup-survey', { welcome: { verifyEmail: 'riya@example.com' } });
    expect(screen.getByTestId('setting-up')).toBeInTheDocument();

    expect(await screen.findByTestId('verify-email-notice')).toHaveTextContent('riya@example.com');
    expect(screen.queryByTestId('code-form')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('verify-email-action'));
    expect(screen.getByTestId('code-form')).toHaveAttribute('data-auto', 'true');

    // Closing it leaves the notice where it was.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('code-form')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('verify-email-action'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('code-form')).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId('verify-email-action'));
    fireEvent.click(screen.getByTestId('code-form'));
    expect(await screen.findByTestId('verify-email-done')).toHaveTextContent('Email verified');
    expect(screen.queryByTestId('verify-email-notice')).not.toBeInTheDocument();
  });

  it('has nothing to verify for an account made with a number, and a plain loader for a visit', async () => {
    mount({}, '/signup-survey', { welcome: { verifyEmail: null } });
    expect(screen.getByTestId('setting-up')).toBeInTheDocument();
    expect(await screen.findByTestId('survey-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('verify-email-notice')).not.toBeInTheDocument();
  });

  it('shows only a spinner to someone who is not new', () => {
    mount();
    expect(screen.getByTestId('survey-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('setting-up')).not.toBeInTheDocument();
  });

  it('can be left for later with nothing saved, and goes on to where they were heading', async () => {
    const save = mount();
    fireEvent.click(await screen.findByTestId('survey-skip'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/booking/7');
    expect(save).not.toHaveBeenCalled();
  });

  it('goes home when they were heading nowhere', async () => {
    mount({}, '/signup-survey');
    fireEvent.click(await screen.findByTestId('survey-skip'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/');
  });

  it('saves the picks, counting only the active interests under a heading', async () => {
    const save = mount();
    expect(await screen.findByTestId('survey-count')).toHaveTextContent('/ 3');
    await waitFor(() => expect(screen.getByTestId('survey-count')).toHaveTextContent(/^0/));
    for (const name of ['art', 'music', 'dance']) fireEvent.click(screen.getByText(name));
    fireEvent.click(screen.getByTestId('survey-submit'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/booking/7');
    expect(save.mock.calls[0][0]).toEqual({ category_ids: ['art', 'music', 'dance'] });
  });

  it('is never a dead end when the interests cannot be loaded', async () => {
    const down: OpHandler = () => {
      throw new Error('offline');
    };
    mount({ SurveyData: down, SignupSurveyData: down });
    expect(await screen.findByTestId('survey-error')).toHaveTextContent('offline');
    fireEvent.click(screen.getByTestId('survey-skip'));
    expect(await screen.findByTestId('landed')).toBeInTheDocument();
  });
});
