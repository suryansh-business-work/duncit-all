import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from '../src/PageHeader';
import { FROM_SM, PHONE, mediaStyle } from './helpers/mediaStyle';

describe('PageHeader', () => {
  it('renders just the title block (no subtitle, no actions)', () => {
    render(<PageHeader title="Dashboard" />);
    const title = screen.getByText('Dashboard');
    expect(title).toHaveClass('MuiTypography-h5');
    // No weight passed: the theme's own heading weight applies (MUI's default h5 here).
    expect(title).toHaveStyle({ fontWeight: '400' });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is the page h1 whatever variant it is drawn at', () => {
    render(<PageHeader title="Pods" titleVariant="h6" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Pods' })).toHaveClass('MuiTypography-h6');
  });

  it('renders the subtitle when provided', () => {
    render(<PageHeader title="Users" subtitle="All the people" />);
    expect(screen.getByText('All the people')).toHaveClass('MuiTypography-body2');
  });

  it('wraps in a space-between row when actions are provided', () => {
    render(
      <PageHeader
        title="Leads"
        subtitle="Pipeline"
        actions={<button type="button">Add</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByText('Pipeline')).toBeInTheDocument();
  });

  it('respects titleVariant and titleWeight overrides', () => {
    render(<PageHeader title="Big" titleVariant="h4" titleWeight={600} />);
    const title = screen.getByText('Big');
    expect(title).toHaveClass('MuiTypography-h4');
    expect(title).toHaveStyle({ fontWeight: '600' });
  });

  it('stacks the actions under the title on a phone, and keeps one row from sm up', () => {
    render(<PageHeader title="Environment" actions={<button type="button">Open</button>} />);
    const header = screen.getByTestId('page-header');

    expect(mediaStyle(header, PHONE, 'flex-direction')).toBe('column');
    expect(mediaStyle(header, PHONE, 'align-items')).toBe('stretch');
    expect(mediaStyle(header, PHONE, 'flex-wrap')).toBe('nowrap');
    expect(getComputedStyle(header).flexDirection).toBe('row');
    // The title comes first in the document, so it is the top of the column.
    expect(header.firstElementChild).toContainElement(screen.getByRole('heading', { level: 1 }));
  });

  it('stays stacked on a phone when the caller centres the row', () => {
    render(<PageHeader title="Leads" actions={<button type="button">Add</button>} sx={{ alignItems: 'center' }} />);
    const header = screen.getByTestId('page-header');

    expect(getComputedStyle(header).alignItems).toBe('center');
    expect(mediaStyle(header, PHONE, 'align-items')).toBe('stretch');
  });

  it('keeps a leading icon beside the title, above the actions', () => {
    render(
      <PageHeader
        icon={<span data-testid="lead-icon" />}
        title="Server"
        subtitle="Host details"
        actions={<button type="button">Refresh</button>}
      />,
    );
    const row = screen.getByTestId('lead-icon').parentElement as HTMLElement;

    expect(getComputedStyle(row).flexDirection).toBe('row');
    expect(row).toContainElement(screen.getByRole('heading', { level: 1, name: 'Server' }));
    expect(row).toContainElement(screen.getByText('Host details'));
    expect(row).not.toContainElement(screen.getByRole('button', { name: 'Refresh' }));
    // From sm up the title takes the room the actions leave.
    expect(mediaStyle(row, FROM_SM, 'flex')).toBe('1 1 320px');
  });

  it('draws the icon row without any actions', () => {
    render(<PageHeader icon={<span data-testid="lead-icon" />} title="Logs" />);

    expect(screen.getByTestId('page-header')).toContainElement(screen.getByTestId('lead-icon'));
    expect(screen.getByRole('heading', { level: 1, name: 'Logs' })).toBeInTheDocument();
  });

  it('breaks a long unbroken title rather than running off a phone', () => {
    render(<PageHeader title="averyveryverylongportalidentifierwithoutspaces" />);
    expect(getComputedStyle(screen.getByRole('heading', { level: 1 })).overflowWrap).toBe('anywhere');
  });
});
