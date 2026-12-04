/**
 * The brand list in the apps — what mWeb and the native Studio both decide
 * when a partner picks a row's menu item: which Partner app page opens for the
 * parts the apps do not draw, which change waits for a yes, and what that
 * confirmation says. Labels are literal keys so the localization gate sees them.
 */

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The Partner app pages the apps open by their portal path. */
export type BrandPortalPage = 'setup' | 'integrations' | 'products' | 'settings';

/** The setup wizard, the integrations step, a brand's products or its settings, by portal path. */
export function brandPortalPath(brand: Readonly<{ id: string }>, page: BrandPortalPage): string {
  const base = `/ecomm-brand/${brand.id}`;
  if (page === 'setup') return `${base}/edit`;
  if (page === 'integrations') return `${base}/edit?step=integration`;
  return `${base}/${page}`;
}

/** The change waiting for the partner's yes, over each app's own row types. */
export type PendingBrandChange<Brand, Request> =
  | { kind: 'pause' | 'delete'; brand: Brand }
  | { kind: 'withdraw'; brand: Brand; request: Request };

/**
 * The confirmation a menu pick asks for. Withdrawing needs the open request;
 * none when it closed after the menu opened.
 */
export function pendingBrandChange<Brand, Request>(
  key: 'pause' | 'delete' | 'withdraw-deletion',
  brand: Brand,
  request: Request | null,
): PendingBrandChange<Brand, Request> | null {
  if (key !== 'withdraw-deletion') return { kind: key, brand };
  return request ? { kind: 'withdraw', brand, request } : null;
}

/** The confirmation dialog's words, translated. */
export interface BrandChangeDialogText {
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
}

/**
 * What each change asks: withdrawing a deletion request, deleting a brand
 * still in setup, or pausing / reactivating a live one (a paused brand is
 * reactivated). `name` is the brand's name as the partner reads it.
 */
export function brandChangeDialog(
  t: Translate,
  pending: Readonly<{ kind: 'pause' | 'delete' | 'withdraw'; brand: { is_active?: boolean | null } }>,
  name: string,
): BrandChangeDialogText {
  const vars = { vars: { name, brand: name } };
  if (pending.kind === 'withdraw') {
    return {
      title: t('partners.deletionRequest.withdrawTitle', vars),
      message: t('partners.deletionRequest.withdrawBody', vars),
      confirmLabel: t('partners.deletionRequest.withdrawAction'),
      destructive: false,
    };
  }
  if (pending.kind === 'delete') {
    return {
      title: t('partners.brandWizard.danger.deleteConfirmTitle', vars),
      message: t('partners.brandWizard.danger.deleteConfirmBody', vars),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    };
  }
  if (pending.brand.is_active === false) {
    return {
      title: t('partners.ecommBrandPage.reactivateTitle', vars),
      message: t('partners.ecommBrandPage.reactivateBody', vars),
      confirmLabel: t('partners.ecommBrandPage.reactivateAction'),
      destructive: false,
    };
  }
  return {
    title: t('partners.ecommBrandPage.pauseTitle', vars),
    message: t('partners.ecommBrandPage.pauseBody', vars),
    confirmLabel: t('partners.ecommBrandPage.pauseAction'),
    destructive: false,
  };
}
