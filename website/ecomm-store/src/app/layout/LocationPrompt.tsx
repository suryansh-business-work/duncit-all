import { PincodeDialog } from '../../components/pincode-form';
import { useBrowserState } from '../../lib/hydration';
import { STORAGE_KEYS, readStored, writeStored } from '../../lib/storage';
import { isAutomatedVisitor } from '../../lib/visitor';

const today = () => new Date().toDateString();

/** Nobody has said where to deliver, and it was not asked yet today. */
function shouldAsk(): boolean {
  if (readStored(STORAGE_KEYS.pincode)) return false;
  return readStored(STORAGE_KEYS.locationAsked) !== today() && !isAutomatedVisitor();
}

/** The first thing the store asks: the shopper's location. It can wait, but checkout cannot go on without it. */
export function LocationPrompt() {
  const [open, setOpen] = useBrowserState(shouldAsk, false);
  const close = () => {
    writeStored(STORAGE_KEYS.locationAsked, today());
    setOpen(false);
  };
  return <PincodeDialog asking open={open} onClose={close} />;
}
