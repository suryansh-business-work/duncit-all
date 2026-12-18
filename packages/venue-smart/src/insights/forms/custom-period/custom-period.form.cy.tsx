import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { mountFloor } from '../../../../__tests__/common/floor';
import { appSettings, NOW, TextDateField } from '../../../../__tests__/insights/insightFixtures';
import { CustomPeriodForm } from './custom-period.form';

const mount = (from = '2026-12-01', to = '2026-12-10') => {
  const onApply = vi.fn();
  mountFloor(
    <>
      <CustomPeriodForm id="period-spec" from={from} to={to} DateField={TextDateField} onApply={onApply} />
      <button type="submit" form="period-spec">
        Apply
      </button>
    </>,
    { answers: { PublicAppSettings: appSettings } },
  );
  return onApply;
};

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const apply = () => fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CustomPeriodForm', () => {
  it('opens on the days given and hands back the two days picked', async () => {
    const onApply = mount();
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('To')).toHaveValue('2026-12-10');
    type('To', '2026-12-17');
    apply();
    await waitFor(() => expect(onApply).toHaveBeenCalledWith('2026-12-01', '2026-12-17'));
  });

  it('asks for both days', async () => {
    const onApply = mount('', '');
    apply();
    expect((await screen.findAllByText('Choose both dates')).length).toBeGreaterThan(0);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('refuses a day after today in the business time zone', async () => {
    const onApply = mount();
    type('To', '2026-12-18');
    apply();
    expect(await screen.findByText('A statement cannot include future dates')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('refuses more than a year', async () => {
    const onApply = mount('2025-01-01', '2026-12-01');
    apply();
    expect(await screen.findByText(/A statement can cover at most \d+ days/)).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });
});
