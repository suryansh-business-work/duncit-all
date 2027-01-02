import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { completeBrand, policy, wizardBrand } from '@duncit/brand-studio/test-fixtures';
import type { ScriptedAnswer } from '@duncit/brand-studio/test-link';
import BrandWizardStudioPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const ANSWERS = {
  BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
  BrandConsentPolicy: policy(),
  MyPartnerIntegrations: { myPartnerIntegrations: [] },
};
const openNew = () =>
  renderBrandPage(<BrandWizardStudioPage />, { path: '/ecomm-brand/new', route: '/ecomm-brand/new', answers: ANSWERS });
const openEdit = (step: string, brand: unknown, answers: Record<string, ScriptedAnswer> = {}) =>
  renderBrandPage(<BrandWizardStudioPage />, {
    path: '/ecomm-brand/:brandId/edit',
    route: `/ecomm-brand/b1/edit?step=${step}`,
    answers: { ...ANSWERS, MyEcommBrand: { myEcommBrand: brand }, ...answers },
  });
const press = (id: string) => fireEvent.click(screen.getByTestId(id));
const button = (id: string) => screen.getByTestId(id) as HTMLButtonElement;

describe('BrandWizardStudioPage', () => {
  it('opens a new brand under a progress card, with every step in a sheet', async () => {
    openNew();
    expect(await screen.findByTestId('brand-wizard-panel-details')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'New brand' })).toBeInTheDocument();
    expect(screen.getByTestId('brand-wizard-all-steps')).toHaveTextContent('1. Brand details');
    expect(screen.getByTestId('brand-wizard-all-steps')).toHaveTextContent('0% complete · All steps');
    expect(screen.queryByTestId('brand-wizard-stepper')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-steps')).toBeNull();
    // Nowhere to go back to from the first step.
    expect(screen.queryByTestId('brand-wizard-back')).toBeNull();
    expect(screen.getByTestId('brand-wizard-footer')).toHaveStyle({ position: 'sticky' });

    press('brand-wizard-all-steps');
    expect(screen.getByText(/Ten short steps/)).toBeInTheDocument();
    expect(screen.getByTestId('brand-wizard-step-details')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('brand-wizard-step-business')).toHaveAttribute('aria-disabled', 'true');
    press('brand-wizard-step-sheet-close');
    await waitFor(() => expect(screen.queryByTestId('brand-wizard-steps')).toBeNull());
  });

  it('keeps the partner on a step with a wrong field and names the step on the card', async () => {
    openNew();
    await screen.findByTestId('brand-wizard-website');
    fireEvent.change(screen.getByTestId('brand-wizard-website').querySelector('input') as HTMLInputElement, {
      target: { value: 'not a link' },
    });
    press('brand-wizard-next');
    await waitFor(() =>
      expect(screen.getByTestId('brand-wizard-progress-errors')).toHaveTextContent('Brand details: Enter a valid link'),
    );
    expect(screen.getByTestId('brand-wizard-panel-details')).toBeInTheDocument();
  });

  it('opens an earlier step from the sheet and closes it', async () => {
    openEdit('business', wizardBrand());
    await screen.findByTestId('brand-wizard-panel-business');
    press('brand-wizard-all-steps');
    press('brand-wizard-step-details');
    expect(screen.getByTestId('brand-wizard-panel-details')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('brand-wizard-steps')).toBeNull());
  });

  it('offers Submit on review, off until the consent and every review step are done', async () => {
    openEdit('review', wizardBrand());
    await screen.findByTestId('brand-wizard-panel-review');
    expect(button('brand-wizard-submit').disabled).toBe(true);
    expect(screen.getByTestId('brand-wizard-save-draft')).toBeInTheDocument();
  });

  it('only reads on through a submitted brand, and ends on Go to brand', async () => {
    openEdit('consent', completeBrand({ status: 'SUBMITTED' }));
    await screen.findByTestId('brand-wizard-panel-consent');
    expect(screen.getByTestId('brand-wizard-under-review')).toBeInTheDocument();
    expect(screen.queryByTestId('brand-wizard-save-draft')).toBeNull();
    expect(screen.queryByTestId('brand-wizard-submit')).toBeNull();
    press('brand-wizard-next');
    expect(await screen.findByTestId('brand-wizard-panel-integration')).toBeInTheDocument();
    expect(screen.getByTestId('brand-wizard-finish')).toBeInTheDocument();
    expect(screen.queryByTestId('brand-wizard-next')).toBeNull();
  });
});
