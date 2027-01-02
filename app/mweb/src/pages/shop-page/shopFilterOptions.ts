import type { Option } from './ShopCategorySlider';

export const withAll = (options: readonly Option[], allLabel: string): Option[] => [['', allLabel], ...options];
