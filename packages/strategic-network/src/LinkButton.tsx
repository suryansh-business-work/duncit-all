import type { ReactNode } from 'react';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  href: string | null | undefined;
  children: ReactNode;
  icon?: ReactNode;
  testId?: string;
}

/** A page that opens in its own tab; nothing at all when there is no page. */
export default function LinkButton({ href, children, icon = <OpenInNewIcon />, testId }: Readonly<Props>) {
  if (!href) return null;
  return (
    <DuncitButton size="small" startIcon={icon} component="a" href={href} target="_blank" rel="noopener noreferrer" data-testid={testId}>
      {children}
    </DuncitButton>
  );
}
