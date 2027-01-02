import { useState, type ReactNode } from 'react';
import CheckoutSheet from './CheckoutSheet';
import SummaryNavRow from './SummaryNavRow';

interface Props {
  id: string;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** A row and the read-only sheet it opens. */
export default function SheetRow({ id, icon, title, subtitle, children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SummaryNavRow testId={`checkout-row-${id}`} icon={icon} title={title} subtitle={subtitle} onClick={() => setOpen(true)} />
      <CheckoutSheet id={id} open={open} title={title} onClose={() => setOpen(false)}>
        {children}
      </CheckoutSheet>
    </>
  );
}
