import { useParams } from 'react-router';
import BrandWizardPage from './BrandWizardPage';
import type { BrandWizardFrameComponent } from './frame.types';

export { default as BrandWizardPage } from './BrandWizardPage';
export { useBrandWizard } from './useBrandWizard';
export { useBrandWizardActions } from './useBrandWizardActions';
export type { BrandWizardFrameComponent, BrandWizardFrameProps } from './frame.types';

/**
 * `/ecomm-brand/new` and `/ecomm-brand/:brandId/edit`. Keyed by the id so the
 * move from `new` to the minted id remounts the page with a clean form.
 * `Frame` replaces the page's own drawing with the app's.
 */
export function BrandWizardRoute({ Frame }: Readonly<{ Frame?: BrandWizardFrameComponent }>) {
  const { brandId } = useParams<{ brandId: string }>();
  return <BrandWizardPage key={brandId ?? 'new'} brandId={brandId ?? null} Frame={Frame} />;
}

