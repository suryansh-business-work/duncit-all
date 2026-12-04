import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CLUB_ADMIN_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/app-settings';
import ClubHostsHeader from '../src/hosts/ClubHostsHeader';
import InactiveHostsAlert from '../src/hosts/InactiveHostsAlert';
import HostIdentity from '../src/hosts/HostIdentity';
import HostScoreBar from '../src/hosts/HostScoreBar';
import { clubHostColumns } from '../src/hosts/hostColumns';
import { hostLastPodLabel, hostMonthProgress, scoreColor } from '../src/hosts/hostDisplay';
import type { ClubHostRow } from '../src/types';
import { hostRow, renderWithProviders } from './testkit';

const t = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(CLUB_ADMIN_BUNDLE) }).t;
const summary = (over: Record<string, unknown> = {}) => ({
  club_id: 'club-1',
  club_name: 'Sunrise Tennis Club',
  host_count: 2,
  inactive_count: 1,
  inactivity_days: 14,
  monthly_pod_target: 8,
  ...over,
});

describe('InactiveHostsAlert', () => {
  it('warns about one quiet host in the singular, with what to do', () => {
    render(<InactiveHostsAlert summary={summary()} />);
    const alert = screen.getByTestId('club-hosts-inactive-alert');
    expect(alert).toHaveTextContent('1 host has not run a pod in the last 14 days');
    expect(alert).toHaveTextContent('Call or message them');
  });

  it('counts several quiet hosts in the plural', () => {
    render(<InactiveHostsAlert summary={summary({ inactive_count: 3, host_count: 5 })} />);
    expect(screen.getByTestId('club-hosts-inactive-alert')).toHaveTextContent('3 hosts have not run a pod in the last 14 days');
  });

  it('says every host is active when none is quiet', () => {
    render(<InactiveHostsAlert summary={summary({ inactive_count: 0 })} />);
    expect(screen.getByTestId('club-hosts-all-active')).toHaveTextContent('Every host has run a pod in the last 14 days.');
  });

  it('shows nothing for a club with no hosts', () => {
    const { container } = render(<InactiveHostsAlert summary={summary({ host_count: 0, inactive_count: 0 })} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ClubHostsHeader', () => {
  it('heads the page with the club and links back to the surface’s clubs list', () => {
    renderWithProviders(<ClubHostsHeader clubName="Sunrise Tennis Club" backTo="/clubs/manage" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Sunrise Tennis Club' })).toBeInTheDocument();
    expect(screen.getByText('Club Admin · Hosts')).toBeInTheDocument();
    expect(screen.getByTestId('club-hosts-back')).toHaveAttribute('href', '/clubs/manage');
    expect(screen.getByTestId('club-hosts-back')).toHaveTextContent('Back to clubs');
  });

  it('holds the title’s place while the club name loads', () => {
    renderWithProviders(<ClubHostsHeader backTo="/club-admin/clubs" />);
    expect(screen.getByTestId('club-hosts-title').querySelector('.MuiSkeleton-root')).not.toBeNull();
  });
});

describe('HostIdentity and HostScoreBar', () => {
  it('marks only an inactive host, and shows the photo when there is one', () => {
    const { rerender } = render(<HostIdentity host={hostRow({ is_inactive: true, photo_url: 'https://x.test/p.jpg' })} />);
    expect(screen.getByTestId('club-host-inactive-host-1')).toHaveTextContent('Inactive');
    expect(document.querySelector('img')).toHaveAttribute('src', 'https://x.test/p.jpg');
    rerender(<HostIdentity host={hostRow()} />);
    expect(screen.queryByTestId('club-host-inactive-host-1')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('reads the score as a percent and a labelled bar', () => {
    render(<HostScoreBar score={75} />);
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Performance score 75 percent' })).toHaveAttribute('aria-valuenow', '75');
  });
});

describe('hostDisplay', () => {
  it('names a host with no pod yet, and dates one who has run one', () => {
    expect(hostLastPodLabel(null, t)).toBe('No pod yet');
    const dated = hostLastPodLabel('2026-11-18T12:30:00.000Z', t);
    expect(dated).not.toBe('No pod yet');
    expect(dated).toMatch(/2026|Nov|18/);
  });

  it('shows the month as done / target and colours a met target green', () => {
    expect(hostMonthProgress({ completed_this_month: 6, monthly_target: 8 }, t)).toBe('6 / 8');
    expect(scoreColor(100)).toBe('success');
    expect(scoreColor(99)).toBe('warning');
  });
});

describe('clubHostColumns', () => {
  const columns = clubHostColumns(t);
  const byField = (field: string) => {
    const column = columns.find((c) => c.field === field);
    if (!column) throw new Error(`no ${field} column`);
    return column;
  };
  const host = hostRow() as ClubHostRow;

  it('heads every column in the club admin’s words', () => {
    expect(columns.map((c) => c.headerName)).toEqual(['Host', 'Contact', 'Last pod', 'This month', 'Score', 'Upcoming', 'Engagement']);
  });

  it('gives each column the value the grid sorts and exports by', () => {
    expect(byField('name').valueGetter?.(host)).toBe('Meera Nair');
    expect(byField('contact').valueGetter?.(host)).toBe('+91 98765 43210 +91 98765-43211 meera@example.com');
    expect(byField('contact').valueGetter?.({ ...host, phone: null, whatsapp: null })).toBe('meera@example.com');
    expect(byField('last_pod_at').valueGetter?.({ ...host, last_pod_at: null })).toBe('No pod yet');
    expect(byField('completed_this_month').valueGetter?.(host)).toBe('6 / 8');
    expect(byField('score').valueGetter?.(host)).toBe(75);
    expect(byField('upcoming_count').valueGetter?.(host)).toBe(2);
    expect(byField('engagement_status_label').valueGetter?.(host)).toBe('Active');
  });

  it('draws the host, the dialable contacts, the score bar and the status chip', () => {
    render(
      <div>
        {['name', 'contact', 'score', 'engagement_status_label'].map((field) => (
          <div key={field}>{byField(field).cellRenderer?.(host)}</div>
        ))}
      </div>,
    );
    expect(screen.getByText('Meera Nair')).toBeInTheDocument();
    expect(screen.getByTestId('club-host-contact-host-1-phone')).toHaveAttribute('href', 'tel:+919876543210');
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });
});
