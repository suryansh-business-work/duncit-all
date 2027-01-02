import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import PodHistoryRow from '../PodHistoryRow';
import type { PodHistoryItem } from '../queries';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('../../../utils/dateFormat', () => ({ useDateFormat: () => ({ formatTime: () => '5:30 PM' }) }));

const pod = (over: object = {}) => ({
  id: 'p1',
  pod_title: 'Chess night',
  pod_date_time: '2099-03-15T12:00:00.000Z',
  pod_type: 'PAID',
  pod_images_and_videos: [],
  locality: 'Gomti Nagar',
  zone_name: 'East',
  ...over,
});

const renderRow = (over: object = {}) =>
  render(
    <MemoryRouter>
      <PodHistoryRow item={{ id: 'm1', status: 'JOINED', seats: 1, pod: pod(), ...over } as unknown as PodHistoryItem} />
    </MemoryRouter>
  );

const row = () => screen.getByTestId('pod-history-card-m1');

describe('PodHistoryRow', () => {
  it('leads to its booking and says the day, time and state of an upcoming pod', () => {
    renderRow();
    expect(row()).toHaveAttribute('href', '/pod-history/m1');
    expect(row()).toHaveTextContent('Chess night');
    expect(row()).toHaveTextContent('15 Mar · 5:30 PM');
    expect(row()).toHaveTextContent(fallbackT('mweb.podHistory.statusJoined'));
    expect(row()).not.toHaveTextContent('Gomti Nagar');
  });

  it('adds the seat count when more than one seat was booked', () => {
    renderRow({ seats: 3 });
    expect(row()).toHaveTextContent(fallbackT('mweb.podHistory.seatsChip', { vars: { count: 3 } }));
  });

  it('says where a pod that has happened was, not at what time', () => {
    renderRow({ pod: pod({ pod_date_time: '2020-03-15T12:00:00.000Z' }) });
    expect(row()).toHaveTextContent('15 Mar · Gomti Nagar');
    expect(row()).not.toHaveTextContent('5:30 PM');
  });

  it('falls back to the zone when a past pod has no locality', () => {
    renderRow({ pod: pod({ pod_date_time: '2020-03-15T12:00:00.000Z', locality: '' }) });
    expect(row()).toHaveTextContent('15 Mar · East');
  });

  it('names a booking whose pod is gone, with no day or time', () => {
    renderRow({ pod: null });
    expect(row()).toHaveTextContent(fallbackT('mweb.podHistory.pod'));
    expect(row()).not.toHaveTextContent('5:30 PM');
  });

  it('shows the cover picture when the pod has one', () => {
    const { container } = renderRow({ pod: pod({ pod_images_and_videos: [{ url: 'https://img/cover.jpg', type: 'IMAGE' }] }) });
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://img/cover.jpg');
  });

  it('says where the refund of a backed-out booking stands', () => {
    renderRow({ status: 'BACKED_OUT', participation: { refund_status: 'PENDING' } });
    expect(row()).toHaveTextContent(
      `${fallbackT('mweb.podHistory.statusBackedOut')} · ${fallbackT('mweb.podHistory.refundPending')}`
    );
  });
});
