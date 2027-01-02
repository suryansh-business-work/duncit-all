import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import ClubWhatsappPage from '../index';
import { PINNED_BAR_ROOM } from '../../../components/PinnedBottomBar';
import { fallbackT } from '../../../i18n/fallback';

// The panel has its own suite in @duncit/whatsapp-groups; here it only has to get the club.
vi.mock('@duncit/whatsapp-groups', () => ({
  ClubWhatsappPanel: ({ clubId, nav }: { clubId: string; nav: { view: string | null; open: (view: 'log' | null) => void } }) => (
    <>
      <div data-testid="club-wa-panel">{clubId}</div>
      <button type="button" onClick={() => nav.open(nav.view ? null : 'log')}>
        {nav.view ?? 'hub'}
      </button>
    </>
  ),
}));

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clubs/c1/whatsapp']}>
      <Routes>
        <Route path="/clubs/:clubId/whatsapp" element={<ClubWhatsappPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

/** Club Studio › a club › WhatsApp: the Partners console's club WhatsApp panel for the club in the address. */
describe('ClubWhatsappPage', () => {
  it('titles the page WhatsApp and shows the panel of the club in the address', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fallbackT('directory.clubs.tabWhatsapp'));
    expect(fallbackT('directory.clubs.tabWhatsapp')).toBe('WhatsApp');
    expect(screen.getByTestId('club-wa-panel')).toHaveTextContent('c1');
  });

  it('keeps room under the page for the panel’s pinned action', () => {
    renderPage();
    expect(screen.getByTestId('club-whatsapp-page').parentElement).toHaveStyle({ paddingBottom: PINNED_BAR_ROOM });
  });

  it('goes back to the club’s pods', () => {
    renderPage();
    const back = screen.getByTestId('club-whatsapp-back');
    expect(back).toHaveTextContent(fallbackT('clubAdmin.pods.clubPods'));
    fireEvent.click(back);
    expect(screen.getByTestId('where')).toHaveTextContent('/clubs/c1/pods');
  });

  it('names the open page from the address, and closes it again', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'hub' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fallbackT('directory.clubs.whatsapp.logTitle'));
    expect(screen.queryByTestId('club-whatsapp-back')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'log' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fallbackT('directory.clubs.tabWhatsapp'));
    expect(screen.getByTestId('club-whatsapp-back')).toBeInTheDocument();
  });

  it('carries the panel’s own words in the bundled copy, so they never show as keys', () => {
    expect(fallbackT('directory.clubs.whatsapp.title')).toBe('WhatsApp integration & automation');
  });
});
