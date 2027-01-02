import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import PageHeader from '../PageHeader';
import SectionHeader from '../SectionHeader';
import AccountInfoRow from '../../pages/account-page/AccountInfoRow';

const chevron = () => screen.queryByTestId('ChevronRightRoundedIcon');

describe('PageHeader, centred', () => {
  it('centres the title and still goes back', () => {
    const onBack = vi.fn();
    render(<PageHeader title="Settings" onBack={onBack} centred />);
    expect(screen.getByTestId('page-header-title')).toHaveStyle({ textAlign: 'center' });
    fireEvent.click(screen.getByTestId('page-header-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('SectionHeader, compact', () => {
  it('draws a plain link with no chevron', () => {
    const onAction = vi.fn();
    render(<SectionHeader title="Badges" actionLabel="View all" onAction={onAction} compact />);
    expect(chevron()).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('section-header-action'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('AccountInfoRow', () => {
  it('ends a verified detail on its tick, not a chevron', () => {
    render(<AccountInfoRow icon={null} label="Email" value="a@b.co" verified onClick={vi.fn()} />);
    expect(chevron()).not.toBeInTheDocument();
  });

  it('ends any other detail on a chevron', () => {
    render(<AccountInfoRow icon={null} label="Phone" value="1" onClick={vi.fn()} />);
    expect(chevron()).toBeInTheDocument();
  });
});
