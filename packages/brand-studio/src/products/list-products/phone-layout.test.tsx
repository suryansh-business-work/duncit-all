import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { StepBody } from './list-products.form-ui';
import PhoneStepHeader from './PhoneStepHeader';
import { ProductFormHarness, type ProductFormApi } from './__tests__/formHarness';
import type { ProductListingValues } from './list-products.types';
import { productGstRatesMock } from '../../../__tests__/product-fixtures';
import { renderWithProviders } from '../../../__tests__/render';

afterEach(cleanup);

const renderPhoneStep = (step: number, defaultValues?: Partial<ProductListingValues>) => {
  const apiRef: { current: ProductFormApi | null } = { current: null };
  renderWithProviders(
    <ProductFormHarness
      apiRef={apiRef}
      defaultValues={defaultValues}
      renderFields={({ control, watch, setValue }) => (
        <StepBody step={step} brandId="" control={control} watch={watch} setValue={setValue} onPickImage={vi.fn()} phone />
      )}
    />,
    { mocks: [productGstRatesMock([0, 5, 18])] },
  );
  return apiRef;
};

describe('the app layout of the listing wizard', () => {
  it('names the step and how far along it is', () => {
    renderWithProviders(<PhoneStepHeader steps={['Category', 'Product']} active={1} />);
    expect(screen.getByRole('heading', { name: '2. Product' })).toBeTruthy();
    expect(screen.getByText('Step 2 of 2')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Product' }).getAttribute('aria-valuenow')).toBe('100');
  });

  it('picks the package type from chips and writes it to the form', () => {
    const apiRef = renderPhoneStep(1);
    const chip = screen.getByRole('radio', { name: 'Polybag' });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-checked')).toBe('true');
    expect(apiRef.current?.getValues('package_type')).toBe('POLYBAG');
  });

  it('picks the GST rate from chips and writes it to the form', async () => {
    const apiRef = renderPhoneStep(1);
    fireEvent.click(await screen.findByRole('radio', { name: '5%' }));
    expect(apiRef.current?.getValues('tax_percent')).toBe(5);
  });

  it('keeps Add category on the first step', () => {
    renderPhoneStep(0);
    expect(screen.getByTestId('category-rows-add')).toBeTruthy();
  });

  it('leads the preview with the first variant image', () => {
    const variants = [{ option_label: 'Chicken', option_values: [], image_urls: ['https://img.example.test/a.jpg'] }];
    renderPhoneStep(5, { variants: variants as ProductListingValues['variants'] });
    expect(screen.getByTestId('preview-hero').getAttribute('src')).toBe('https://img.example.test/a.jpg');
    expect(getComputedStyle(screen.getByTestId('preview-hero')).borderRadius).toBe('4px');
  });
});
