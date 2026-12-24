import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import ManagerOnly from '../../../src/components/ManagerOnly';
import { renderScreen } from '../helpers/render';

const session = vi.hoisted(() => ({ roles: [] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));

const mount = (message?: string) =>
  renderScreen(
    <ManagerOnly message={message}>
      <p>The managers page</p>
    </ManagerOnly>,
    {},
  );

beforeEach(() => {
  session.roles = ['SUPPORT_USER'];
  session.loading = false;
});

describe('ManagerOnly', () => {
  it('says plainly that the page is for Learning managers when the page names nothing else', () => {
    mount();

    expect(screen.getByText('Only Learning managers can open this page.')).toBeTruthy();
    expect(screen.queryByText('The managers page')).toBeNull();
    expect(screen.getByRole('link', { name: 'All training' }).getAttribute('href')).toBe('/');
  });

  it('says what the page hides when it is told to', () => {
    mount('Only Learning managers can see the team.');

    expect(screen.getByText('Only Learning managers can see the team.')).toBeTruthy();
    expect(screen.queryByText('Only Learning managers can open this page.')).toBeNull();
  });

  it('shows the page to a Learning manager', () => {
    session.roles = ['LEARNING_MANAGER'];
    mount();

    expect(screen.getByText('The managers page')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows nothing while the session is still loading', () => {
    session.loading = true;
    const { container } = mount();

    expect(container.querySelector('p')).toBeNull();
    expect(screen.queryByText(/Only Learning managers/)).toBeNull();
  });
});
