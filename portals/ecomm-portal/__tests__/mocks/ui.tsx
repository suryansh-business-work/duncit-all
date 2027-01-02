import type { ReactNode } from 'react';

/** '@duncit/ui' stand-in: the status chip prints its label so a test can read it. */
export type StatusColorMap = Record<string, string>;

interface StatusChipProps {
  label: string;
  status: string;
  colorMap: StatusColorMap;
  'data-testid'?: string;
}

export function StatusChip({ label, 'data-testid': testId }: Readonly<StatusChipProps>) {
  return <span data-testid={testId}>{label}</span>;
}

/** Tests type a whole search at once, so there is nothing to wait out. */
export const useDebouncedValue = <T,>(value: T): T => value;

export { BackHeader } from '../../../../packages/ui/src/BackHeader';
export { InfoRow, type InfoRowVariant } from '../../../../packages/ui/src/InfoRow';
export { SectionCard } from '../../../../packages/ui/src/SectionCard';
export { PageHeader } from '../../../../packages/ui/src/PageHeader';
export { QueryGuard } from '../../../../packages/ui/src/QueryGuard';
export { mergeSx } from '../../../../packages/ui/src/mergeSx';
