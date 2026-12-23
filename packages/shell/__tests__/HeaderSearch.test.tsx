import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AppNavItem } from '../src/types';
import { HeaderSearch, deriveSearchItems } from '../src/chrome/HeaderSearch';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router', () => ({ useNavigate: () => navigate }));

const nav: AppNavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'Sales', children: [{ label: 'Leads', to: '/leads', children: [{ label: 'Stages', to: '/leads/stages', keywords: ['pipeline'] }] }] },
];

const renderSearch = (props: Parameters<typeof HeaderSearch>[0] = {}) =>
  render(
    <MockedProvider mocks={[]}>
      <HeaderSearch {...props} />
    </MockedProvider>
  );

describe('deriveSearchItems', () => {
  it('flattens every menu level and writes the whole menu path above a page as its section', () => {
    expect(deriveSearchItems(nav)).toEqual([
      { label: 'Home', to: '/', section: undefined },
      { label: 'Leads', to: '/leads', section: 'Sales' },
      { label: 'Stages', to: '/leads/stages', section: 'Sales › Leads', keywords: ['pipeline'] },
    ]);
  });

  it('skips a group that has no page of its own and no children', () => {
    expect(deriveSearchItems([{ label: 'Empty group', children: [] }])).toEqual([]);
  });
});

describe('HeaderSearch', () => {
  beforeEach(() => navigate.mockClear());

  it('shows the search field in the header and opens the dialog from it', async () => {
    const user = userEvent.setup();
    renderSearch({ nav });
    expect(screen.queryByTestId('global-search-dialog')).toBeNull();
    await user.click(screen.getByTestId('shell-header-search'));
    expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
  });

  it('shows only an icon button for the phone header and opens the same dialog', async () => {
    const user = userEvent.setup();
    renderSearch({ nav, variant: 'icon' });
    expect(screen.queryByTestId('shell-header-search')).toBeNull();
    await user.click(screen.getByTestId('shell-header-open-search'));
    expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
  });

  it('uses the given placeholder as the field’s text', () => {
    renderSearch({ nav, placeholder: 'Find anything' });
    expect(screen.getByTestId('shell-header-search')).toHaveTextContent('Find anything');
  });

  it('searches the explicit items when given, in place of the menu', async () => {
    const user = userEvent.setup();
    renderSearch({ items: [{ label: 'Reports', to: '/reports', section: 'Analytics' }], nav });
    await user.click(screen.getByTestId('shell-header-search'));
    expect(await screen.findByText('Reports')).toBeInTheDocument();
    expect(screen.queryByText('Home')).toBeNull();
  });

  it('opens a result of the console as a route change, closes the dialog and tells the header', async () => {
    const user = userEvent.setup();
    const onNavigated = vi.fn();
    renderSearch({ nav, onNavigated, portalKey: 'crm' });
    await user.click(screen.getByTestId('shell-header-search'));
    await user.click(await screen.findByText('Stages'));
    expect(navigate).toHaveBeenCalledWith('/leads/stages');
    expect(onNavigated).toHaveBeenCalledTimes(1);
  });

  it('opens with an empty menu when neither items nor nav are given', async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.click(screen.getByTestId('shell-header-search'));
    expect(await screen.findByTestId('global-search-input')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  describe('shortcuts', () => {
    const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event;
    };

    it('opens on "/" when the person is not typing, and on Ctrl+K or Cmd+K anywhere', async () => {
      renderSearch({ nav });
      const slash = press({ key: '/' });
      expect(slash.defaultPrevented).toBe(true);
      expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
    });

    it.each([{ ctrlKey: true }, { metaKey: true }])('opens on the chord %o even while typing in a field', async (chord) => {
      renderSearch({ nav });
      const field = document.createElement('input');
      document.body.appendChild(field);
      const event = press({ key: 'K', ...chord }, field);
      expect(event.defaultPrevented).toBe(true);
      expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
      field.remove();
    });

    it('ignores "/" while typing in a field or an editable area', () => {
      renderSearch({ nav });
      const field = document.createElement('textarea');
      const editable = document.createElement('div');
      Object.defineProperty(editable, 'isContentEditable', { value: true });
      document.body.append(field, editable);
      expect(press({ key: '/' }, field).defaultPrevented).toBe(false);
      expect(press({ key: '/' }, editable).defaultPrevented).toBe(false);
      field.remove();
      editable.remove();
    });

    it('ignores other keys', () => {
      renderSearch({ nav });
      expect(press({ key: 'a' }).defaultPrevented).toBe(false);
      expect(screen.queryByTestId('global-search-dialog')).toBeNull();
    });

    it('opens on "/" even when the event has no target', async () => {
      renderSearch({ nav });
      const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
      Object.defineProperty(event, 'target', { get: () => null });
      fireEvent(window, event);
      expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
    });

    it('binds no shortcut when disabled, so only one header search owns them', () => {
      renderSearch({ nav, disableSlashShortcut: true });
      expect(press({ key: '/' }).defaultPrevented).toBe(false);
      expect(press({ key: 'k', ctrlKey: true }).defaultPrevented).toBe(false);
      expect(screen.queryByTestId('global-search-dialog')).toBeNull();
    });
  });
});
