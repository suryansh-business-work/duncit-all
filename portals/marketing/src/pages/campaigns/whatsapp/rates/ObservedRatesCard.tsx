import { AisensyObservedRatesCard, type AisensyObservedBills } from '@duncit/whatsapp-groups';
import type { WhatsappRates } from '../queries';
import ApplyObservedRates from './ApplyObservedRates';

interface Props {
  rates: WhatsappRates;
  readOnly: boolean;
}

/** The Apply these rates button under the bills, priced in the saved rates' currency. Kept outside the component so React never remounts it. */
const applyAction = (symbol: string) => (bills: AisensyObservedBills) => <ApplyObservedRates {...bills} symbol={symbol} />;

/** AiSensy's bills beside the saved rates (the same card Communications shows), with Apply these rates for a seat that may change them. */
export default function ObservedRatesCard({ rates, readOnly }: Readonly<Props>) {
  return <AisensyObservedRatesCard rates={rates} actions={readOnly ? undefined : applyAction(rates.currency_symbol)} />;
}
