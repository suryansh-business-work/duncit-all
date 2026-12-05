import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import NumbersBanner from '../../../src/pages/whatsapp-bots/numbers/NumbersBanner';

describe('NumbersBanner', () => {
  it('warns about OpenWA only while its gateway events are off', () => {
    const { rerender } = render(<NumbersBanner provider="OPENWA" eventsEnabled={false} webhookSecretSet={false} />);
    expect(screen.getByTestId('agents-numbers-events-off')).toBeInTheDocument();
    rerender(<NumbersBanner provider="OPENWA" eventsEnabled webhookSecretSet={false} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns about AiSensy only while its webhook secret is missing, and always says how to add it', () => {
    const { rerender } = render(<NumbersBanner provider="AISENSY" eventsEnabled={false} webhookSecretSet={false} />);
    expect(screen.getByTestId('agents-numbers-secret-missing')).toBeInTheDocument();
    rerender(<NumbersBanner provider="AISENSY" eventsEnabled={false} webhookSecretSet />);
    expect(screen.queryByTestId('agents-numbers-secret-missing')).toBeNull();
    expect(screen.getByText(/add \?secret= with the webhook secret at the end by hand/)).toBeInTheDocument();
  });
});
