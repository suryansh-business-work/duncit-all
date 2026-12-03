import type { JSX } from 'react';
import { Navigate } from 'react-router';
import { STUDIO_OPTIONS_ENTRY, heldStudioModes, type PartnerStudioMode } from '@duncit/utils';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useUserInfo } from '../../user-info/useUserInfo';
import RouteFallback from '../RouteFallback';
import { withAuth, withProducts } from './routeGuards';

interface Props {
  /** The studio the page belongs to — whose role it needs, and whose Options page it falls back to. */
  mode: PartnerStudioMode;
  /** The option's Admin feature flag (`app_studio_*`). */
  flag: string;
  children: JSX.Element;
}

/**
 * A Studio option's own page: shown only while its Admin flag is on and only to
 * an account holding the studio's role — the Partner app's SectionGate, on the
 * phone. A flag switched off sends the partner back to the studio's Options
 * page (where the option is hidden too); a missing row keeps the page, so an
 * older server never takes it away. Without the role there is nothing to show,
 * so it goes Home, as the Studio itself does. The server still checks every read
 * and write; this only stops a page that cannot work from rendering.
 */
export function StudioPageGate({ mode, flag, children }: Readonly<Props>) {
  const enabled = useFeatureFlag(flag, true);
  const { me, loading } = useUserInfo();
  if (!enabled) return <Navigate to={STUDIO_OPTIONS_ENTRY[mode].path} replace />;
  if (loading) return <RouteFallback />;
  // Products visibility is the route's own guard (withProducts), so it is not asked again here.
  if (!heldStudioModes(me?.roles ?? [], { products: true }).includes(mode)) return <Navigate to="/" replace />;
  return children;
}

/** Signed in, the studio's role, and the option's flag on — the Brand studio's pages also need products on. */
export function withStudioPage(mode: PartnerStudioMode, flag: string, element: JSX.Element) {
  const gated = (
    <StudioPageGate mode={mode} flag={flag}>
      {element}
    </StudioPageGate>
  );
  return mode === 'ECOMM' ? withProducts(gated) : withAuth(gated);
}
