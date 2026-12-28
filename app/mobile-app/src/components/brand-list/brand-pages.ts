import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

/** The pages of one brand its row menu and its own page lead to. */
export type BrandPage = 'view' | 'setup' | 'integrations' | 'products' | 'settings';

/** Opens one of a brand's pages. "Brand settings" is its pickup addresses, as in the Partner app. */
export function openBrandPage(
  navigation: Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>,
  id: string,
  page: BrandPage,
) {
  const doors: Record<BrandPage, () => void> = {
    view: () => navigation.navigate('BrandDetails', { id }),
    setup: () => navigation.navigate('BrandWizard', { id }),
    integrations: () => navigation.navigate('BrandWizard', { id, step: 'integration' }),
    products: () => navigation.navigate('BrandProducts', { brandId: id }),
    settings: () => navigation.navigate('BrandWarehouses', { brandId: id }),
  };
  doors[page]();
}
