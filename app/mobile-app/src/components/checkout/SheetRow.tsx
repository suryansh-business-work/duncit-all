import { useState, type ReactNode } from 'react';

import { CheckoutSheet } from './CheckoutSheet';
import { SummaryNavRow, type SummaryNavRowProps } from './SummaryNavRow';

interface Props {
  id: string;
  icon: SummaryNavRowProps['icon'];
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** A row and the read-only sheet it opens. */
export function SheetRow({ id, icon, title, subtitle, children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SummaryNavRow
        testID={`checkout-row-${id}`}
        icon={icon}
        title={title}
        subtitle={subtitle}
        onPress={() => setOpen(true)}
      />
      <CheckoutSheet id={id} open={open} title={title} onClose={() => setOpen(false)}>
        {children}
      </CheckoutSheet>
    </>
  );
}
