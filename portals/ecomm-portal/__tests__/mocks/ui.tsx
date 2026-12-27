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

interface WithTitle {
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}

export const PageHeader = ({ title, subtitle }: Readonly<WithTitle>) => (
  <header>
    <h1>{title}</h1>
    <p>{subtitle}</p>
  </header>
);

export const SectionCard = ({ title, children }: Readonly<WithTitle>) => (
  <section>
    <h2>{title}</h2>
    {children}
  </section>
);

export const InfoRow = ({ label, value }: Readonly<{ label: string; value: ReactNode }>) => (
  <div>
    {label}: {value}
  </div>
);

interface QueryGuardProps {
  loading: boolean;
  error?: { message: string };
  children: () => ReactNode;
}

export function QueryGuard({ loading, error, children }: Readonly<QueryGuardProps>) {
  if (error) return <p role="alert">{error.message}</p>;
  return loading ? <p>loading</p> : <>{children()}</>;
}
