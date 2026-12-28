import { DeskActionsSheet } from '@/components/brand-studio/DeskActionsSheet';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandActionItem, BrandActionKey } from './brand-actions';

interface Props {
  /** The brand's name. */
  title: string;
  items: BrandActionItem[];
  onPick: (key: BrandActionKey) => void;
  onClose: () => void;
}

/** A brand row's menu as a sheet — the Partner table's row menu. Mounted only while open. */
export function BrandActionsSheet({ title, items, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DeskActionsSheet
      title={title}
      items={items.map((item) => ({ ...item, label: t(item.label) }))}
      onPick={onPick}
      onClose={onClose}
      testID="brand"
    />
  );
}
