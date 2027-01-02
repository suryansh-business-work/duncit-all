import type { ComponentProps } from 'react';
import type { BrandWizardRoute } from '@duncit/brand-studio';

export type BrandWizardFrameProps = ComponentProps<NonNullable<ComponentProps<typeof BrandWizardRoute>['Frame']>>;
