import type { LineInput } from '../desk/lines';
import { DishPickForm, toLineInput, type DishPickValues } from '../forms/dish-pick';
import type { PosDish } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import PosDialog from '../shared/PosDialog';

interface Props {
  dish: PosDish;
  symbol: string;
  onAdd: (line: LineInput) => Promise<unknown>;
  onClose: () => void;
}

/** The picker a dish with sizes or choices opens. */
export default function DishPickDialog({ dish, symbol, onAdd, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const submit = async (values: DishPickValues) => {
    onClose();
    await onAdd(toLineInput(dish, values));
  };
  return (
    <PosDialog
      open
      title={t('venueSmartWebPos.menu.pickTitle', { vars: { name: dish.name } })}
      subtitle={showPaise(dish.price_paise, symbol)}
      onClose={onClose}
      testId="dish-pick-dialog"
    >
      <DishPickForm dish={dish} symbol={symbol} onSubmit={submit} onCancel={onClose} />
    </PosDialog>
  );
}
