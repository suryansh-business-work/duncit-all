import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PlaceChargeTag from '../PlaceChargeTag';
import PodPlaceChargesSection from '../PodPlaceChargesSection';

describe('PlaceChargeTag', () => {
  it('says who pays the charge', () => {
    const { rerender } = render(<PlaceChargeTag charge={{ is_mandatory: true }} />);
    expect(screen.getByText('Every guest must pay this')).toBeInTheDocument();
    rerender(<PlaceChargeTag charge={{ is_mandatory: false }} />);
    expect(screen.getByText('Pay only if you use it')).toBeInTheDocument();
  });

  it('claims nothing for a charge the host has not answered for', () => {
    const { container } = render(<PlaceChargeTag charge={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('PodPlaceChargesSection', () => {
  it('tags each charge on the pod page', () => {
    render(
      <PodPlaceChargesSection
        charges={[
          { label: 'Entry', amount: 200, is_mandatory: true },
          { label: 'Locker', amount: 50, is_mandatory: false },
        ]}
      />,
    );
    expect(screen.getByText('Every guest must pay this')).toBeInTheDocument();
    expect(screen.getByText('Pay only if you use it')).toBeInTheDocument();
  });
});
