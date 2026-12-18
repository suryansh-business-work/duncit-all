import { useEffect, useState } from 'react';
import { fireAndForget } from '@duncit/logs';
import { Stack, Typography } from '@mui/material';
import { venuePosScan } from '@duncit/utils';
import { useSmartHost } from '../../common/host';
import type { LineInput } from '../desk/lines';
import { BarcodeForm } from '../forms/barcode';
import { needsPick } from '../forms/dish-pick';
import type { PosDish } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';

interface Props {
  dishes: readonly PosDish[];
  /** A change is running or a dish's choices are open: scans wait their turn. */
  paused: boolean;
  onAdd: (line: LineInput) => Promise<unknown>;
  /** The dish has sizes or choices: open them, as a tap on it does. */
  onPick: (dish: PosDish) => void;
}

/**
 * Scan or type a barcode to add its dish. Packs scanned faster than the bill
 * saves are kept and added one by one, so none is lost.
 */
export default function ScanToAdd({ dishes, paused, onAdd, onPick }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const [waiting, setWaiting] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const [code] = waiting;
    if (paused || adding || code === undefined) return;
    const addOne = async () => {
      setWaiting((codes) => codes.slice(1));
      const { dish, refusal } = venuePosScan(t, dishes, code);
      setResult(dish ? null : { ok: false, text: refusal });
      if (!dish) return;
      if (needsPick(dish)) {
        onPick(dish);
        return;
      }
      setAdding(true);
      // A refusal has already been said out loud by the bill's own write.
      const added = await onAdd({ dish_id: dish.id, qty: 1 });
      if (added) setResult({ ok: true, text: t('venueSmartPos.scan.added', { vars: { name: dish.name } }) });
      setAdding(false);
    };
    fireAndForget(addOne(), logger, 'venue-smart', 'pos.scan');
  }, [waiting, paused, adding, dishes, onAdd, onPick, t, logger]);

  return (
    <Stack spacing={0.5} data-testid="pos-scan">
      <BarcodeForm onCode={(code) => setWaiting((codes) => [...codes, code])} />
      <Typography variant="body2" role="status" color={result?.ok ? 'success.main' : 'error.main'} data-testid="pos-scan-result">
        {result?.text}
      </Typography>
    </Stack>
  );
}
