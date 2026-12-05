import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { notifyError } from '@duncit/dialogs';
import ChatTranscript from '../src/test-chat/ChatTranscript';
import MessageBubble from '../src/test-chat/MessageBubble';
import StepTrace from '../src/test-chat/StepTrace';
import type { StepStatus } from '../src/types';
import { renderWithProviders } from './testkit';
import { resetApollo } from './hooks-mock';
import { en, run } from './automation-fixtures';
import { message } from './test-chat-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  resetApollo();
  localStorage.clear();
  vi.mocked(notifyError).mockClear();
});

describe('ChatTranscript', () => {
  it('adds no status line while the run is still going', () => {
    renderWithProviders(<ChatTranscript run={run({ status: 'RUNNING', messages: [message({})] })} />);
    expect(screen.getByText('Welcome aboard')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('titles the preview of an email with no subject by the preview name, and closes it', async () => {
    renderWithProviders(<ChatTranscript run={run({ status: 'COMPLETED', messages: [message({ kind: 'email', subject: '', html: '<p>Hi</p>', text: '' })] })} />);
    fireEvent.click(screen.getByRole('button', { name: en('ai.automation.test.emailPreviewTitle') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTitle(en('ai.automation.test.emailPreviewTitle'))).toHaveAttribute('srcdoc', '<p>Hi</p>');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('StepTrace', () => {
  it('shows a status this portal has no word for as the server sent it', () => {
    renderWithProviders(
      <StepTrace defaultExpanded steps={[{ node_id: 'n1', kind: 'delay', status: String('RETRIED') as StepStatus, detail: 'second try', at: '2026-10-01T10:00:00.000Z' }]} />
    );
    expect(screen.getByText('RETRIED')).toBeInTheDocument();
    expect(screen.getByText('second try')).toBeInTheDocument();
  });
});

describe('MessageBubble', () => {
  /** Reads the theme the bubble is drawn with, to know the tint it should carry. */
  let palette: { primary: string } = { primary: '' };
  function ThemeProbe() {
    palette = { primary: useTheme().palette.primary.main };
    return null;
  }

  it('tints the flow’s own message more strongly in dark mode than in light', () => {
    const first = renderWithProviders(
      <>
        <ThemeProbe />
        <MessageBubble message={message({})} onOpenEmail={vi.fn()} />
      </>
    );
    expect(screen.getByTestId('automation-message-out')).toHaveStyle({ backgroundColor: alpha(palette.primary, 0.28) });
    first.unmount();

    localStorage.setItem('duncit_color_mode', 'light');
    renderWithProviders(
      <>
        <ThemeProbe />
        <MessageBubble message={message({})} onOpenEmail={vi.fn()} />
      </>
    );
    expect(screen.getByTestId('automation-message-out')).toHaveStyle({ backgroundColor: alpha(palette.primary, 0.1) });
  });
});
