import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { courierWebhookUrl } from '@duncit/forms/schemas';

/** What the brand pages need from the app they are mounted in. */
export interface BrandStudioHostValue {
  /** The API server's origin of this environment: ShipRocket posts its tracking updates there. */
  apiOrigin: string;
}

const HostContext = createContext<BrandStudioHostValue | null>(null);

export function BrandStudioHost({ apiOrigin, children }: Readonly<BrandStudioHostValue & { children: ReactNode }>) {
  const value = useMemo(() => ({ apiOrigin }), [apiOrigin]);
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

/** Where ShipRocket posts tracking updates, or null when the app gave no API origin: a wrong address is worse than none. */
export function useCourierWebhookUrl(): string | null {
  const host = useContext(HostContext);
  return host ? courierWebhookUrl(host.apiOrigin) : null;
}
