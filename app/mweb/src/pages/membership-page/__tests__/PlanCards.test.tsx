import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PlanCards from '../PlanCards';
import type { MembershipPlanData } from '../queries';

const plan = (key: string, extra: Partial<MembershipPlanData> = {}): MembershipPlanData => ({
  id: key,
  key,
  name: key,
  tagline: '',
  price_label: '199',
  price_note: '',
  badge_label: '',
  accent_color: '',
  cta_label: 'Coming soon',
  ...extra,
});

describe('PlanCards', () => {
  it('lists every tier in the admin order, each with a shut button', () => {
    render(
      <PlanCards
        plans={[
          plan('plus', { badge_label: 'Popular', tagline: 'More pods', price_note: 'per month' }),
          plan('pro', { accent_color: '#123456' }),
        ]}
      />,
    );

    const cards = screen.getByTestId('membership-plans').querySelectorAll('[data-testid^="membership-plan-"]:not(button)');
    expect([...cards].map((card) => card.getAttribute('data-testid'))).toEqual(['membership-plan-plus', 'membership-plan-pro']);
    expect(screen.getByText('Popular')).toBeInTheDocument();
    expect(screen.getByText('More pods')).toBeInTheDocument();
    expect(screen.getByText('per month')).toBeInTheDocument();
    expect(screen.getByTestId('membership-plan-cta-plus')).toBeDisabled();
    expect(screen.getByTestId('membership-plan-cta-pro')).toBeDisabled();
  });
});
