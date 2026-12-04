import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'products',
  name: 'Products',
  fullName: 'Duncit Products',
  tagline: 'Manage the product catalog and roadmap.',
  taglineKey: 'shell.portal.products.tagline',
  promoTitle: 'Build what matters',
  promoTitleKey: 'shell.portal.products.promoTitle',
  promoText: 'Catalog, inventory and roadmap from one console.',
  promoTextKey: 'shell.portal.products.promoText',
  portalLabel: 'Products Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/16782755/pexels-photo-16782755.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['PRODUCTS_MANAGER']),
  tokenKey: 'products_token',
  colorModeKey: 'products_color_mode',
  accent: { light: '#fdba74', main: '#ea580c', hover: '#c2410c', active: '#9a3412' },
  nav: [
    { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
    {
      label: 'Catalog', labelKey: 'shell.nav.catalog',
      icon: 'inventory',
      children: [
        { label: 'Duncit Products', labelKey: 'shell.nav.duncitProducts', to: '/inventory', icon: 'inventory' },
        { label: 'Brands', labelKey: 'shell.nav.brands', to: '/catalog/brands', icon: 'storefront' },
      ],
    },
    {
      label: 'Brands & Products Review', labelKey: 'shell.nav.brandsAndProductsReview',
      icon: 'storefront',
      children: [
        { label: 'Brands Review', labelKey: 'shell.nav.brandsReview', to: '/ecomm/brands', icon: 'storefront' },
        { label: 'Products Reviews', labelKey: 'shell.nav.productsReviews', to: '/ecomm/product-requests', icon: 'rule' },
      ],
    },
    {
      label: 'Ecomm Requests', labelKey: 'shell.nav.ecommRequests',
      icon: 'inventory',
      children: [
        { label: 'Brand Request', labelKey: 'shell.nav.brandRequest', to: '/ecomm/brand-request', icon: 'storefront' },
        { label: 'Product Request', labelKey: 'shell.nav.productRequest', to: '/ecomm/product-request', icon: 'inventory' },
      ],
    },
    { label: 'Pickup Address Approval', labelKey: 'shell.nav.warehouseApproval', to: '/warehouse-approval', icon: 'warehouse' },
    {
      label: 'Fulfilment', labelKey: 'shell.nav.fulfilment',
      icon: 'local_shipping',
      children: [
        { label: 'Orders', labelKey: 'shell.nav.orders', to: '/orders', icon: 'local_shipping' },
        { label: 'Product Returns', labelKey: 'shell.nav.productReturns', to: '/returns', icon: 'compare' },
      ],
    },
    {
      label: 'Delete Requests', labelKey: 'shell.nav.deleteRequests',
      icon: 'block',
      children: [
        { label: 'Product Deletion Requests', labelKey: 'shell.nav.productDeletionRequests', to: '/deletion-requests/products', icon: 'inventory' },
        { label: 'Brand Deletion Requests', labelKey: 'shell.nav.brandDeletionRequests', to: '/deletion-requests/brands', icon: 'storefront' },
        { label: 'Deletion Refunds', labelKey: 'shell.nav.deletionRefunds', to: '/deletion-requests/refunds', icon: 'receipt' },
        { label: 'Deletion Settings', labelKey: 'shell.nav.deletionSettings', to: '/deletion-requests/settings', icon: 'settings' },
      ],
    },
    {
      label: 'Cart', labelKey: 'shell.nav.cart',
      icon: 'shopping_cart',
      children: [
        { label: 'Cart Settings', labelKey: 'shell.nav.cartSettings', to: '/cart/settings', icon: 'settings' },
      ],
    },
    // Show or hide each Brand Studio option in the Partner app, mWeb and native.
    { label: 'Studio Options', labelKey: 'shell.nav.studioOptions', to: '/studio-options', icon: 'tune' },
    {
      label: 'Settings', labelKey: 'shell.nav.settings',
      icon: 'settings',
      children: [
        { label: 'Duncit Pickup Addresses', labelKey: 'shell.nav.duncitWarehouseLocations', to: '/settings/warehouses', icon: 'warehouse' },
        { label: 'Pod Shop Slider', labelKey: 'shell.nav.podShopSlider', to: '/settings/pod-shop-slider', icon: 'view_carousel' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
