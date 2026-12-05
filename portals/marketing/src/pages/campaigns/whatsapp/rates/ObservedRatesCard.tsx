import { AisensyObservedRatesCard } from '@duncit/whatsapp-groups';
import type { WhatsappRates } from '../queries';
import ApplyObservedRates from './ApplyObservedRates';

interface Props {
  rates: WhatsappRates;
  readOnly: boolean;
}

/** AiSensy's bills beside the saved rates (the same card Communications shows), with Apply these rates for a seat that may change them. */
export default function ObservedRatesCard({ rates, readOnly }: Readonly<Props>) {
  return <AisensyObservedRatesCard rates={rates} actions={readOnly ? undefined : (bills) => <ApplyObservedRates {...bills} symbol={rates.currency_symbol} />} />;
}
