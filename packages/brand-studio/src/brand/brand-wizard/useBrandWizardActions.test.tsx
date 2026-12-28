import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink, type SentOperation } from '../../../__tests__/scripted-link';
import { blankBrand } from '../schema';
import type { BrandWizardForm } from './useBrandWizard';
import { useBrandWizardActions } from './useBrandWizardActions';

afterEach(cleanup);

/** The wizard's own actions on two buttons, for the states no step can be clicked into. */
function Actions({ brandId, onId }: Readonly<{ brandId: string | null; onId: (id: string | null) => void }>) {
  const form = { getValues: () => ({ ...blankBrand, brand_name: 'Chai Point' }) } as unknown as BrandWizardForm;
  const actions = useBrandWizardActions({ brandId, form, onChanged: () => {} });
  return (
    <>
      <button type="button" onClick={() => actions.ensureBrandId().then(onId)}>
        ensure
      </button>
      <button type="button" onClick={actions.finish}>
        finish
      </button>
    </>
  );
}

const mount = (brandId: string | null) => {
  const sent: SentOperation[] = [];
  const onId = vi.fn();
  renderWithProviders(<Actions brandId={brandId} onId={onId} />, {
    route: '/ecomm-brand/new',
    link: scriptedLink({ SaveEcommBrand: { saveEcommBrand: { __typename: 'EcommBrand', id: 'b9' } } }, sent),
  });
  return { sent, onId };
};

describe('useBrandWizardActions', () => {
  it('saves a new brand to get the id a step needs', async () => {
    const { sent, onId } = mount(null);
    fireEvent.click(screen.getByRole('button', { name: 'ensure' }));
    await waitFor(() => expect(onId).toHaveBeenCalledWith('b9'));
    const saves = sent.filter((op) => op.name === 'SaveEcommBrand');
    expect(saves).toHaveLength(1);
    expect(saves[0].variables).toMatchObject({ brand_doc_id: null, input: { brand_name: 'Chai Point' } });
  });

  it('answers a saved brand\u2019s id without saving it again', async () => {
    const { sent, onId } = mount('b1');
    fireEvent.click(screen.getByRole('button', { name: 'ensure' }));
    await waitFor(() => expect(onId).toHaveBeenCalledWith('b1'));
    expect(sent.some((op) => op.name === 'SaveEcommBrand')).toBe(false);
  });

  it.each([
    ['b1', '/ecomm-brand/b1'],
    [null, '/ecomm-brand'],
  ])('finishes brand %s at %s', async (brandId, path) => {
    mount(brandId);
    fireEvent.click(screen.getByRole('button', { name: 'finish' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(path));
  });
});
