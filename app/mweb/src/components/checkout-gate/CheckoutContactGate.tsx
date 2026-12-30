import CheckoutRequirementsCard from './CheckoutRequirementsCard';
import ContactVerifyDialog from './ContactVerifyDialog';
import TicketCard from './TicketCard';
import type { ContactGate } from './useContactGate';

/** What a checkout shows above Pay about the buyer's contact: the two ways to
 * prove one, or (on a pod) where the ticket goes — and the dialog either opens. */
export default function CheckoutContactGate({ gate, paying }: Readonly<{ gate: ContactGate; paying: boolean }>) {
  const { me, sheet } = gate;
  if (!me) return null;

  return (
    <>
      {gate.blocked && <CheckoutRequirementsCard gate={gate} />}
      {!gate.blocked && gate.pod && <TicketCard gate={gate} me={me} paying={paying} />}
      {sheet && <ContactVerifyDialog gate={gate} me={me} sheet={sheet} />}
    </>
  );
}
