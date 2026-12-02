import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import NearbyFilterForm from './nearby-filter.form';

const radius = () => screen.getByRole('slider', { name: fallbackT('discoverNearby.filter.radius') });
const count = () => screen.getByRole('slider', { name: fallbackT('discoverNearby.filter.count') });
const apply = () => fireEvent.click(screen.getByTestId('nearby-filter-apply'));

describe('NearbyFilterForm', () => {
  it('starts from the values in use and shows each as words', () => {
    render(<NearbyFilterForm values={{ radius_km: 8, limit: 40 }} onApply={vi.fn()} />);
    expect(radius()).toHaveValue('8');
    expect(screen.getByTestId('nearby-filter-radius_km-value')).toHaveTextContent(
      fallbackT('discoverNearby.filter.radiusValue', { vars: { radius: 8 } }),
    );
    expect(screen.getByTestId('nearby-filter-limit-value')).toHaveTextContent(
      fallbackT('discoverNearby.filter.countValue', { vars: { count: 40 } }),
    );
    expect(radius()).toHaveAttribute('aria-valuetext', fallbackT('discoverNearby.filter.radiusValue', { vars: { radius: 8 } }));
  });

  it('applies what the sliders are moved to, inside 1–25 km and 0–100 pods', async () => {
    const onApply = vi.fn();
    render(<NearbyFilterForm values={{ radius_km: 5, limit: 30 }} onApply={onApply} />);
    expect(radius()).toHaveAttribute('min', '1');
    expect(radius()).toHaveAttribute('max', '25');
    expect(count()).toHaveAttribute('max', '100');
    fireEvent.change(radius(), { target: { value: '12' } });
    fireEvent.change(count(), { target: { value: '0' } });
    apply();
    await waitFor(() => expect(onApply).toHaveBeenCalledWith({ radius_km: 12, limit: 0 }, expect.anything()));
  });

  it('puts the defaults back on Reset', async () => {
    const onApply = vi.fn();
    render(<NearbyFilterForm values={{ radius_km: 20, limit: 90 }} onApply={onApply} />);
    fireEvent.click(screen.getByTestId('nearby-filter-reset'));
    apply();
    await waitFor(() => expect(onApply).toHaveBeenCalledWith({ radius_km: 5, limit: 30 }, expect.anything()));
  });

  it('refuses a value from outside the range, naming it, and applies nothing', async () => {
    const onApply = vi.fn();
    render(<NearbyFilterForm values={{ radius_km: 40, limit: 150 }} onApply={onApply} />);
    apply();
    expect(await screen.findByText(fallbackT('discoverNearby.filter.radiusRange', { vars: { min: 1, max: 25 } }))).toBeInTheDocument();
    expect(screen.getByText(fallbackT('discoverNearby.filter.countRange', { vars: { min: 0, max: 100 } }))).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });
});
