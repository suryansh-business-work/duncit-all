import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { FormProvider, useForm } from 'react-hook-form';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import type { CrmOptionGroup } from '@/api/crm.types';
import EcommTrackingSection from '@/forms/ecomm-lead/sections/EcommTrackingSection';

// Each lead type has its own stages; only the status lists matter here.
const config = {
  lead_sources: [],
  priorities: ['Medium'],
  venue_lead_statuses: ['Site visit'],
  host_lead_statuses: ['Demo'],
  ecomm_lead_statuses: ['Catalogue shared', 'Order placed'],
  creator_lead_statuses: ['Pitched'],
  community_lead_statuses: ['Admin contacted'],
} as unknown as CrmOptionGroup;

function Harness({ children }: Readonly<{ children: ReactNode }>) {
  const methods = useForm({ defaultValues: { lead_source: '', assigned_user_id: '', lead_status: '', priority: 'Medium', next_follow_up_date: null, notes: '' } });
  return <FormProvider {...methods}>{children}</FormProvider>;
}

const statusOptions = (ui: ReactNode) => {
  render(
    <MockedProvider mocks={[]}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Harness>{ui}</Harness>
      </LocalizationProvider>
    </MockedProvider>,
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Lead Status/ }));
  return within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
};

describe('Lead status list in the ecomm, creator and community forms', () => {
  it('offers the ecomm stages on the ecomm form', () => {
    expect(statusOptions(<EcommTrackingSection config={config} />)).toEqual(['Catalogue shared', 'Order placed']);
  });

  it('offers the creator stages on the creator form', () => {
    expect(statusOptions(<EcommTrackingSection config={config} entity="CREATOR_LEAD" />)).toEqual(['Pitched']);
  });

  it('offers the community stages on the community form', () => {
    expect(statusOptions(<EcommTrackingSection config={config} entity="COMMUNITY_LEAD" />)).toEqual(['Admin contacted']);
  });
});
