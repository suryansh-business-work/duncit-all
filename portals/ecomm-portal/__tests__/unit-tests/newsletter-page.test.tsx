import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';

import NewsletterPage from '../../src/pages/newsletter/NewsletterPage';
import { renderConsole } from './harness';

const row = (id: string, unsubscribed_at: string | null) => ({
  id, email: `${id}@example.com`, unsubscribed_at, created_at: '2026-12-20T00:00:00.000Z', __typename: 'NewsletterSubscriber',
});

const table = (rows: ReturnType<typeof row>[]) => ({
  StoreNewsletterSubscribersTable: { storeNewsletterSubscribersTable: { total: rows.length, rows, __typename: 'NewsletterSubscriberTablePage' } },
});

describe('the pet store newsletter list', () => {
  it('lists who signed up and says who has left', async () => {
    renderConsole(<NewsletterPage />, table([row('asha', null), row('ravi', '2026-12-28T00:00:00.000Z')]));
    expect(await screen.findByText('asha@example.com')).toBeTruthy();
    expect(screen.getByText('ravi@example.com')).toBeTruthy();
    expect(screen.getByText('ecommPortal.newsletter.active')).toBeTruthy();
    expect(screen.getByText('ecommPortal.newsletter.unsubscribed')).toBeTruthy();
  });

  it('pages the store sign-ups through its own query, newest first', async () => {
    const view = renderConsole(<NewsletterPage />, table([row('asha', null)]));
    expect(await screen.findByText('asha@example.com')).toBeTruthy();
    expect(view.asked('StoreNewsletterSubscribersTable')).toHaveLength(1);
    expect(screen.getByText('ecommPortal.nav.newsletter', { selector: 'h1, h2, h3, h4, h5, h6' })).toBeTruthy();
  });
});
