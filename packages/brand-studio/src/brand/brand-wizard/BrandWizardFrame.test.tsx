import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { BrandWizardRoute, type BrandWizardFrameProps } from './index';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink } from '../../../__tests__/scripted-link';
import { policy, wizardBrand } from '../../../__tests__/brand-fixtures';

afterEach(cleanup);

function Frame({ title, status, percent, activeStep, states, onJump, body, actions, dangerZone }: Readonly<BrandWizardFrameProps>) {
  return (
    <div data-testid="app-frame">
      <h1>{title}</h1>
      <output data-testid="app-frame-state">{`${activeStep}/${states.length}/${percent}/${actions.stepKey}`}</output>
      <button type="button" onClick={() => onJump(1)}>
        jump
      </button>
      {status}
      {body}
      {dangerZone}
    </div>
  );
}

describe('BrandWizardRoute with an app Frame', () => {
  it('hands the app the open step and leaves its own stepper and progress line out', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/ecomm-brand/:brandId/edit" element={<BrandWizardRoute Frame={Frame} />} />
      </Routes>,
      {
        route: '/ecomm-brand/b1/edit?step=details',
        link: scriptedLink(
          {
            BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
            MyEcommBrand: { myEcommBrand: wizardBrand({ status: 'APPROVED' }) },
            BrandConsentPolicy: policy(),
            MyPartnerIntegrations: { myPartnerIntegrations: [] },
          },
          [],
        ),
      },
    );

    expect(await screen.findByTestId('brand-wizard-brand-name')).toBeTruthy();
    expect(screen.getByTestId('app-frame-state').textContent).toMatch(/^0\/10\/\d+\/details$/);
    expect(screen.getByTestId('brand-wizard-approved')).toBeTruthy();
    expect(screen.queryByTestId('brand-wizard-stepper')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-progress')).toBeNull();

    fireEvent.click(screen.getByText('jump'));
    expect(screen.getByTestId('app-frame-state').textContent).toContain('1/10/');
    expect(screen.getByTestId('app-frame-state').textContent).toContain('/business');
  });
});
