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

  const openStep = (step: string) =>
    renderWithProviders(
      <Routes>
        <Route path="/ecomm-brand/:brandId/edit" element={<BrandWizardRoute Frame={Frame} />} />
      </Routes>,
      {
        route: `/ecomm-brand/b1/edit?step=${step}`,
        link: scriptedLink(
          {
            BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
            MyEcommBrand: {
              myEcommBrand: wizardBrand({
                product_categories: ['Dog treats'],
                documents: [{ __typename: 'BrandDocument', type: 'GST', url: 'https://cdn.example.com/gst.pdf' }],
              }),
            },
            BrandConsentPolicy: policy(),
            MyPartnerIntegrations: { myPartnerIntegrations: [] },
          },
          [],
        ),
      },
    );

  it('draws the categories as rows that can be removed', async () => {
    openStep('categories');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove, Dog treats' }));
    expect(screen.queryByTestId('brand-wizard-category-list')).toBeNull();
  });

  it('draws each document as a card that links, renames and removes it', async () => {
    openStep('documents');
    expect((await screen.findByRole('link', { name: 'Uploaded, GST' })).getAttribute('href')).toBe(
      'https://cdn.example.com/gst.pdf',
    );
    fireEvent.change(screen.getByDisplayValue('GST'), { target: { value: 'Trademark' } });
    expect(screen.getByDisplayValue('Trademark')).toBeTruthy();
    fireEvent.click(screen.getByTestId('brand-wizard-document-remove'));
    expect(screen.queryByTestId('brand-wizard-document-list')).toBeNull();
  });

  it('pairs the short address fields', async () => {
    openStep('address');
    expect(await screen.findByTestId('brand-wizard-city')).toBeTruthy();
    for (const id of ['brand-wizard-state', 'brand-wizard-postal-code', 'brand-wizard-country']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it('keeps the upload action of each picture in the phone layout', async () => {
    openStep('media');
    expect(await screen.findByTestId('brand-wizard-logo')).toBeTruthy();
    expect(screen.getByTestId('brand-wizard-cover')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /upload|change/i })).toHaveLength(2);
  });

  it('lists each reviewed value beside its label, with an Edit per section', async () => {
    openStep('review');
    expect(await screen.findByTestId('brand-review-edit-details')).toBeTruthy();
    expect(screen.getByText('Brand name')).toBeTruthy();
  });

  it('shows the consent wording with its signing action', async () => {
    openStep('consent');
    expect(await screen.findByTestId('brand-consent-policy')).toBeTruthy();
    expect(screen.getByTestId('brand-consent-sign')).toBeTruthy();
  });
});
