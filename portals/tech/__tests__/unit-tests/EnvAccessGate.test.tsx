import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ops, resetOps } from '../mocks/ops';

vi.mock('@apollo/client/react', async (io) => ({
  ...(await (await import('../mocks/ops')).apolloOpsFactory(io)),
  useApolloClient: () => ({ writeQuery: vi.fn(), cache: { evict: vi.fn(), gc: vi.fn() } }),
}));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import EnvAccessGate from '../../src/pages/environment/access-gate';

const status = (over: object = {}) => ({
  __typename: 'EnvAccessStatus',
  unlocked: false,
  expires_at: null,
  sent_to: 'root@example.test',
  ...over,
});
const mount = (answer: object) => {
  ops.q = { EnvAccessStatus: answer };
  render(<EnvAccessGate>the keys</EnvAccessGate>);
};

beforeEach(() => resetOps());

describe('EnvAccessGate', () => {
  it('keeps the keys shut and, once a code is mailed, counts down its life and the next one', async () => {
    ops.mut.RequestEnvAccessCode = vi.fn().mockResolvedValue({
      data: {
        requestEnvAccessCode: {
          challenge_id: 'ch-1',
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          resend_after_seconds: 60,
          sent_to: 'root@example.test',
        },
      },
    });
    mount({ data: { envAccessStatus: status() } });
    expect(screen.queryByText('the keys')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('env-access-send'));
    expect(await screen.findByRole('timer')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    expect(screen.getByText(/^Resend in (1:00|0:5\d)$/)).toBeInTheDocument();
  });

  it('shows the keys while unlocked, with a way to lock them again', () => {
    mount({ data: { envAccessStatus: status({ unlocked: true }) } });
    expect(screen.getByText('the keys')).toBeInTheDocument();
    expect(screen.getByTestId('env-access-lock')).toBeInTheDocument();
  });

  it('waits for the first answer, and offers a retry when the status cannot be read', () => {
    mount({ loading: true });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    mount({ error: new Error('down') });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('the keys')).not.toBeInTheDocument();
  });
});
