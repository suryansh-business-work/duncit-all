/** Details' header reads back what the host settled: when, where, how many, the ticket. */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { formatStatementMoney } from '@duncit/utils';

import PodSummaryCard from '../PodSummaryCard';
import { blankCreatePodForm, type CreatePodFormValues, type CreatePodVenue } from '../create-pod.types';
import { fallbackT } from '../../../../i18n/fallback';

vi.mock('../../../../hooks/usePricing', () => ({ usePricing: () => ({ currency: '₹' }) }));
vi.mock('../../../../utils/dateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: () => '5 Jan, 6 PM', formatTime: () => '8 PM' }),
}));

const venues = [{ id: 'v1', venue_name: 'Duncit Hall' }] as unknown as CreatePodVenue[];
const onEdit = vi.fn();

function Harness({ values }: Readonly<{ values: Partial<CreatePodFormValues> }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, ...values } });
  return <PodSummaryCard form={form} venues={venues} onEdit={onEdit} />;
}

const guests = (count: number) => fallbackT('mweb.createPod.summaryGuests', { vars: { count } });
const start = new Date('2027-01-05T12:30:00.000Z');

describe('PodSummaryCard', () => {
  it('shows nothing until a start time is set', () => {
    const { container } = render(<Harness values={{}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('names the host’s own venue, not the Duncit venue left in the form', () => {
    render(
      <Harness
        values={{
          pod_mode: 'PHYSICAL',
          venue_source: 'OWN',
          own_venue_name: ' Terrace Room ',
          venue_id: 'v1',
          pod_date_time: start,
          pod_type: 'FREE',
          no_of_spots: 12,
        }}
      />,
    );
    const card = screen.getByTestId('create-pod-summary');
    expect(card).toHaveTextContent(['Terrace Room', guests(12), fallbackT('mweb.createPod.summaryFree')].join(' · '));
    expect(card).not.toHaveTextContent('Duncit Hall');
    expect(card).toHaveTextContent('5 Jan, 6 PM');
    expect(card).not.toHaveTextContent('8 PM');
  });

  it('names the booked venue with the whole window and price, and goes back to edit', () => {
    render(
      <Harness
        values={{
          pod_mode: 'PHYSICAL',
          venue_source: 'DUNCIT',
          venue_id: 'v1',
          pod_date_time: start,
          pod_end_date_time: new Date('2027-01-05T14:30:00.000Z'),
          pod_amount: 299,
          no_of_spots: 10,
        }}
      />,
    );
    expect(screen.getByTestId('create-pod-summary')).toHaveTextContent(
      ['Duncit Hall', guests(10), formatStatementMoney(299, '₹')].join(' · '),
    );
    expect(screen.getByTestId('create-pod-summary')).toHaveTextContent('5 Jan, 6 PM – 8 PM');
    fireEvent.click(screen.getByTestId('create-pod-summary-edit'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
