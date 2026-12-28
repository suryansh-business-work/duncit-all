import { DeletionRequestSheet } from '@/components/brand-list/DeletionRequestSheet';
import { DeskActionsSheet } from '@/components/brand-studio/DeskActionsSheet';
import type { BrandProductsDesk } from '@/hooks/useBrandProducts';
import { RunAdSheet } from './ad/RunAdSheet';
import { ProductConfirmDialog } from './ProductConfirmDialog';
import type { ProductActions } from './useProductActions';

interface Props {
  desk: BrandProductsDesk;
  actions: ProductActions;
}

/** The sheet a listing's menu opened: the menu itself, a confirmation, a deletion request or an ad. */
export function ProductDialogs({ desk, actions }: Readonly<Props>) {
  const { sheet, close } = actions;
  switch (sheet?.kind) {
    case 'menu':
      return (
        <DeskActionsSheet
          title={sheet.product.product_name}
          items={actions.itemsFor(sheet.product)}
          onPick={(key) => actions.pick(sheet.product, key)}
          onClose={close}
          testID="product"
        />
      );
    case 'confirm':
      return (
        <ProductConfirmDialog
          pending={sheet.pending}
          busy={desk.busy}
          onConfirm={() => actions.confirm(sheet.pending)}
          onClose={close}
        />
      );
    case 'deletion':
      return (
        <DeletionRequestSheet target={sheet.target} onClose={close} onDone={desk.deletionChanged} />
      );
    case 'ad':
      return (
        <RunAdSheet
          product={sheet.product}
          kind={sheet.adKind}
          onClose={close}
          onSubmitted={actions.adSubmitted}
        />
      );
    default:
      return null;
  }
}
