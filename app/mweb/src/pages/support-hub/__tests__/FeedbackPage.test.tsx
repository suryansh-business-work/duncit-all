import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { SUBMIT_APP_FEEDBACK_SDL, buildAppFeedbackInput } from '@duncit/slack';
import FeedbackPage from '../FeedbackPage';

vi.mock('react-router', async (io) => {
  const actual = await io<typeof import('react-router')>();
  return { ...actual, useNavigate: () => vi.fn() };
});

const SUBMIT = gql(SUBMIT_APP_FEEDBACK_SDL);
const MESSAGE = 'The app crashes when I open it';
// The page also sends what it knows about the browser (user agent, screen size,
// the screen the report came from) so support can reproduce it — read here from
// the same jsdom globals so the expectation holds on any machine.
const input = buildAppFeedbackInput({
  category: 'Bug',
  message: MESSAGE,
  platform: 'web',
  media_urls: [],
  device_os: globalThis.navigator.userAgent,
  device_model: `${globalThis.screen.width}x${globalThis.screen.height}`,
  source_screen: '/',
});
// The attachment picker reads breakpoints off the theme the app root provides.
const testTheme = createTheme();

const renderPage = (mocks: readonly unknown[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <ThemeProvider theme={testTheme}>
        <MemoryRouter>
          <FeedbackPage />
        </MemoryRouter>
      </ThemeProvider>
    </MockedProvider>,
  );

const fillMessage = (value: string) =>
  fireEvent.change(screen.getByLabelText(/What's going on/i), { target: { value } });

describe('FeedbackPage', () => {
  it('sends feedback with the default category and confirms success', async () => {
    const mock = {
      request: { query: SUBMIT, variables: { input } },
      result: {
        data: {
          submitAppFeedback: { ok: true, channel: 'C_FB', ts: '1', __typename: 'SlackSendResult' },
        },
      },
    };
    renderPage([mock]);
    fillMessage(MESSAGE);
    fireEvent.click(screen.getByTestId('feedback-submit'));
    await waitFor(() =>
      expect(screen.getByText(/your feedback has been sent/i)).toBeInTheDocument(),
    );
  });

  it('pins Submit to the foot of the page, still submitting the form', () => {
    renderPage([]);
    const submit = screen.getByTestId('feedback-submit');
    expect(screen.getByTestId('feedback-send-bar')).toContainElement(submit);
    expect(submit).toHaveAttribute('type', 'submit');
    expect(submit.closest('form')).not.toBeNull();
  });

  it('blocks submission until the message is long enough', async () => {
    renderPage([]);
    fillMessage('short');
    fireEvent.click(screen.getByTestId('feedback-submit'));
    expect(await screen.findByText(/at least 10 characters/i)).toBeInTheDocument();
    expect(screen.queryByText(/your feedback has been sent/i)).not.toBeInTheDocument();
  });

  it('surfaces a server error without confirming success', async () => {
    const mock = {
      request: { query: SUBMIT, variables: { input } },
      result: { errors: [{ message: 'No Slack channel is configured for feedback' }] },
    };
    renderPage([mock]);
    fillMessage(MESSAGE);
    fireEvent.click(screen.getByTestId('feedback-submit'));
    expect(await screen.findByText(/No Slack channel is configured/i)).toBeInTheDocument();
    expect(screen.queryByText(/your feedback has been sent/i)).not.toBeInTheDocument();
  });
});
