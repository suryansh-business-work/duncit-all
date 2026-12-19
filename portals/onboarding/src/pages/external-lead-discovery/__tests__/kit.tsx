import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { strategicFallbackT } from '@duncit/strategic-network';
import type { AnchorRow } from '../queries';

/** The English copy for a key, as the screen shows it. */
export const t = strategicFallbackT;

/** A page inside what the portal gives it: the API, the address bar, the confirm dialog and the toasts. */
export function show(ui: ReactElement, mocks: MockedResponse[] = [], at = '/external-lead-discovery') {
  return render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={[at]}>
        <ConfirmProvider>
          {ui}
          <NotifyHost />
        </ConfirmProvider>
      </MemoryRouter>
    </MockedProvider>
  );
}

/** Made-up partner: no real person or business. */
export const anchor = (over: Partial<AnchorRow> = {}): AnchorRow => ({
  id: 'host-1',
  entity_type: 'HOST',
  name: 'Asha Pottery',
  category: 'Workshops',
  city: 'Lucknow',
  area: 'Gomti Nagar',
  address: '12 Test Road',
  lat: 26.85,
  lng: 80.95,
  location_precision: 'EXACT',
  location_source: 'PARTNER_ADDRESS',
  centre_kind: 'PERMANENT',
  location_label: '',
  location_verified_at: null,
  directions_url: null,
  onboarding_status: 'ONBOARDED',
  crm_status: 'ONBOARDED',
  partner_url: 'https://onboarding.example.com/hosts/1',
  crm_lead_id: 'lead-1',
  crm_url: 'https://crm.example.com/leads/1',
  onboarding_url: 'https://onboarding.example.com/external-lead-discovery?anchor=host-1',
  identity_pending: false,
  identity_note: '',
  quality_score: 82,
  research_status: 'COMPLETED',
  last_researched_at: '2026-12-02T10:00:00.000Z',
  last_job_id: 'job-1',
  connections: 3,
  ...over,
});

/** Press a button of the confirm dialog that is open: its own buttons come last on the page. */
export async function answer(title: string, label: string) {
  await screen.findByText(title);
  const buttons = screen.getAllByRole('button', { name: label });
  fireEvent.click(buttons[buttons.length - 1]);
}
