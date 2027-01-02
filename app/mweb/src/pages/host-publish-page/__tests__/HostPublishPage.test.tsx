import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import HostPublishPage from '..';

const userInfo = vi.fn();
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => userInfo() }));
vi.mock('../../../components/StudioPageHeader', () => ({ default: () => null }));
vi.mock('@duncit/public-page', () => ({
  PublishPageCard: ({ title }: Readonly<{ title: string }>) => <div data-testid="publish-card">{title}</div>,
}));

afterEach(() => vi.clearAllMocks());

describe('HostPublishPage', () => {
  it('holds a placeholder while the viewer loads', () => {
    userInfo.mockReturnValue({ me: null, loading: true });
    render(<HostPublishPage />);
    expect(screen.getByTestId('host-publish-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('publish-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('host-publish-not-host')).not.toBeInTheDocument();
  });

  it('draws the publish card under the host’s own name', () => {
    userInfo.mockReturnValue({ me: { roles: ['HOST'], full_name: 'Asha Roy' }, loading: false });
    render(<HostPublishPage />);
    expect(screen.getByTestId('publish-card')).toHaveTextContent('Asha Roy');
    expect(screen.queryByTestId('host-publish-not-host')).not.toBeInTheDocument();
  });

  it('tells someone who is not an approved host why there is nothing to publish', () => {
    userInfo.mockReturnValue({ me: { roles: [] }, loading: false });
    render(<HostPublishPage />);
    expect(screen.getByTestId('host-publish-not-host')).toHaveTextContent(
      'Your host page can be published once you are an approved host.',
    );
    expect(screen.queryByTestId('publish-card')).not.toBeInTheDocument();
  });
});
