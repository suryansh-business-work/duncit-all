import { useState } from 'react';
import { DuncitButton } from '@duncit/buttons';
import { onPhone } from '../../common/phone';
import { useVenueSmartCopy } from '../shared/copy';
import CloseShiftDialog from './CloseShiftDialog';

interface Props {
  shiftId: string;
  symbol: string;
  onClosed: () => void;
}

/** "Close shift" and the dialog it opens. */
export default function CloseTill({ shiftId, symbol, onClosed }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const [closing, setClosing] = useState(false);
  return (
    <>
      <DuncitButton variant="outlined" size="small" onClick={() => setClosing(true)} sx={onPhone({ minHeight: 56, fontSize: 16 })} data-testid="pos-close-till">
        {t('venueSmartWebPos.shift.closeButton')}
      </DuncitButton>
      <CloseShiftDialog open={closing} shiftId={shiftId} symbol={symbol} onClose={() => setClosing(false)} onClosed={onClosed} />
    </>
  );
}
