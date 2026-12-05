import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import ChatHeader from '../ChatHeader';

const flags = vi.hoisted(() => ({ current: {} as Record<string, boolean> }));
vi.mock('../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, defaultValue = false) => flags.current[key] ?? defaultValue,
}));

const header = (status: 'OPEN' | 'CLOSED', reopenable = true) => {
  const props = {
    onBack: vi.fn(),
    onResolve: vi.fn(),
    onReopen: vi.fn(),
    onDownload: vi.fn(),
    onEmail: vi.fn(),
  };
  render(<ChatHeader ticketNo="TKT-9" status={status} reopenable={reopenable} {...props} />);
  fireEvent.click(screen.getByTestId('chat-header-menu-button'));
  return props;
};

beforeEach(() => {
  flags.current = {};
});

describe('ChatHeader menu', () => {
  it('offers Mark resolved and no re-open on an open chat', () => {
    const props = header('OPEN');
    expect(screen.queryByTestId('chat-action-reopen')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-action-resolve'));
    expect(props.onResolve).toHaveBeenCalledTimes(1);
  });

  it('offers re-open on a closed chat while re-opening is on', () => {
    const props = header('CLOSED');
    expect(screen.queryByTestId('chat-action-resolve')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-action-reopen'));
    expect(props.onReopen).toHaveBeenCalledTimes(1);
  });

  it('keeps re-open shut once the window has passed', () => {
    header('CLOSED', false);
    expect(screen.getByTestId('chat-action-reopen')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('ChatHeader with re-opening switched off', () => {
  it('shows no re-open item on a closed chat, but still the transcript actions', () => {
    flags.current = { support_ticket_reopen: false };
    const props = header('CLOSED');
    expect(screen.queryByTestId('chat-action-reopen')).not.toBeInTheDocument();
    expect(screen.queryByTestId('chat-action-resolve')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-action-email'));
    expect(props.onEmail).toHaveBeenCalledTimes(1);
    expect(props.onReopen).not.toHaveBeenCalled();
  });
});
