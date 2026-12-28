import { fireEvent, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { BrandWizardRoute } from '../index';
import { renderWithProviders } from '../../../../__tests__/render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../../../../__tests__/scripted-link';
import { policy } from '../../../../__tests__/brand-fixtures';

export { completeBrand, consent, integrationsOf, policy, wizardBrand } from '../../../../__tests__/brand-fixtures';

interface Mount {
  /** Route to open; the new-brand route by default. */
  route?: string;
  brand?: unknown;
  answers?: Record<string, ScriptedAnswer>;
  sent?: SentOperation[];
}

/** The wizard under both of its routes, so a first save can move from /new to /:id/edit. */
export function mountWizard({ route = '/ecomm-brand/new', brand, answers = {}, sent = [] }: Mount = {}) {
  return renderWithProviders(
    <Routes>
      <Route path="/ecomm-brand/new" element={<BrandWizardRoute />} />
      <Route path="/ecomm-brand/:brandId/edit" element={<BrandWizardRoute />} />
      <Route path="*" element={<p>elsewhere</p>} />
    </Routes>,
    {
      route,
      link: scriptedLink(
        {
          BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
          MyEcommBrand: { myEcommBrand: brand ?? null },
          BrandConsentPolicy: policy(),
          MyPartnerIntegrations: { myPartnerIntegrations: [] },
          ...answers,
        },
        sent,
      ),
    },
  );
}

/** The real input inside a form field's test id. */
export const fieldInput = (testId: string) =>
  screen.getByTestId(testId).querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement;

export const typeInto = (testId: string, value: string) => fireEvent.change(fieldInput(testId), { target: { value } });

export const where = () => screen.getByTestId('location').textContent;

export const EDIT = '/ecomm-brand/b1/edit';
