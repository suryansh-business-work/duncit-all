import type { WalletStatementDateFieldProps } from '@duncit/forms';
import { q } from '../common/floor';

/** Noon in Lucknow on 17 December 2026: "today" for every report suite. */
export const NOW = new Date('2026-12-17T06:30:00.000Z');

/** The admin's date settings: Indian time, the device clock. */
export const appSettings = q({
  publicAppSettings: {
    date_format: 'dd MMM yyyy',
    time_format: 'HH:mm',
    time_zone: 'Asia/Kolkata',
    time_source: 'BROWSER',
    custom_time: null,
    custom_time_set_at: null,
    server_time: null,
    min_signup_age: 18,
    draft_retention_days: 30,
    happening_nearby_days: 7,
  },
});

/** A plain text box standing in for the host's date picker: it takes and gives 'yyyy-MM-dd'. */
export function TextDateField({ label, value, onChange, onBlur, required, disabled, error, helperText }: Readonly<WalletStatementDateFieldProps>) {
  const id = `date-${label}`;
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} required={required} disabled={disabled} aria-invalid={error} />
      {helperText ? <span>{helperText}</span> : null}
    </div>
  );
}

/** What was sold over a period. */
export const sales = (over: Record<string, unknown> = {}) =>
  q({
    venueSalesReport: {
      total_paise: 450_000,
      refunds_paise: 20_000,
      paid_orders: 12,
      average_order_paise: 37_500,
      vs_previous_pct: 12.4,
      by_method: [
        { method: 'UPI', paise: 300_000 },
        { method: 'CASH', paise: 150_000 },
        { method: 'CARD', paise: 0 },
      ],
      ...over,
    },
  });

export const currency = q({ publicFinanceSettings: { currency_symbol: '₹' } });

/** Visitors as the server counts them over a period. */
export const footfall = (over: Record<string, unknown> = {}) =>
  q({
    venueFootfall: {
      total_in: 9,
      total_out: 4,
      inside_now: 5,
      hourly: [
        { local_hour: 9, in: 3 },
        { local_hour: 11, in: 6 },
      ],
      peak_hour: { hour: '2026-12-17T05:30:00.000Z', in: 6 },
      gaps: [],
      stale: false,
      ...over,
    },
  });

/** How the tables were used over a period. */
export const floorStats = (over: Record<string, unknown> = {}) =>
  q({ venueFloorStats: { average_stay_minutes: 42, visits: 7, tables_in_use: 3, total_tables: 10, ...over } });
