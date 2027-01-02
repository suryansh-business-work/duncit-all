import { Stack } from '@mui/material';

import type { Verification, VerificationOptions } from '../types';
import AadhaarOtpCard from './AadhaarOtpCard';
import AddressCard from './AddressCard';
import { CardOpenContext, CardSurfaceContext } from './appearance';
import { isContactField } from '../labels';
import BankAccountCard from './BankAccountCard';
import ContactNumberCard from './ContactNumberCard';
import DocumentNumberCard from './DocumentNumberCard';
import EmailCard from './EmailCard';
import IdentityCard from './IdentityCard';

interface Props {
  items: readonly Verification[];
  /** Called after a submission lands, so the host can refetch and toast. */
  onChanged: () => void;
  onError: (msg: string) => void;
  /** myVerificationOptions: which checks a vendor answers at once. Null = everything goes to manual review. */
  options?: VerificationOptions | null;
  /** The member web's card (native twin: VerificationCard): calm rows on it. */
  surfaceSx?: Readonly<Record<string, string>>;
  /** Starts every card open — for a page that shows one check alone. */
  open?: boolean;
}

/**
 * The verification rows, in the order the server returns them.
 *
 * The type → card mapping lives here rather than in each page: mWeb and the
 * partner console rendered the same switch, and one of them fell behind when
 * Email grew a note.
 */
export default function VerificationCards({
  items,
  onChanged,
  onError,
  options,
  surfaceSx,
  open = false,
}: Readonly<Props>) {
  return (
    <CardOpenContext.Provider value={open}>
    <CardSurfaceContext.Provider value={surfaceSx ?? null}>
      <Stack spacing={2} data-testid="verification-cards-list">
        {items.map((item) => {
          if (item.type === 'IDENTITY') {
            return (
              <IdentityCard key={item.type} item={item} onChanged={onChanged} onError={onError} />
            );
          }
          if (item.type === 'ADDRESS') {
            return (
              <AddressCard key={item.type} item={item} onChanged={onChanged} onError={onError} />
            );
          }
          if (item.type === 'AADHAAR' && options?.aadhaar_otp) {
            return <AadhaarOtpCard key={item.type} item={item} onChanged={onChanged} onError={onError} />;
          }
          if (item.type === 'AADHAAR' || item.type === 'PAN') {
            return (
              <DocumentNumberCard
                key={item.type}
                kind={item.type}
                item={item}
                autoCheck={item.type === 'PAN' && Boolean(options?.pan_auto_check)}
                onChanged={onChanged}
                onError={onError}
              />
            );
          }
          if (isContactField(item.type)) {
            return <ContactNumberCard key={item.type} item={{ ...item, type: item.type }} onChanged={onChanged} onError={onError} />;
          }
          if (item.type === 'BANK_ACCOUNT') {
            return <BankAccountCard key={item.type} item={item} onChanged={onChanged} onError={onError} />;
          }
          return <EmailCard key={item.type} item={item} />;
        })}
      </Stack>
    </CardSurfaceContext.Provider>
    </CardOpenContext.Provider>
  );
}
