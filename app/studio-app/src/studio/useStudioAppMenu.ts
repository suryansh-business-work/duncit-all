import { useMemo } from 'react';
import type { PartnerStudioMode, StudioOptionItem } from '@duncit/utils';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { useStudioMenu } from '@/hooks/useStudioMenu';

/**
 * The member app's Studio menu for this app's one studio — the same shared
 * catalogue, Admin app flags, Auto Pods flag, red counts and "open" behaviour
 * as the Duncit app's Options screen for that studio, so nothing is listed or
 * hidden differently here. A studio app holds that studio alone: the other
 * studios stay in the Duncit app and in their own studio apps.
 */
export function useStudioAppMenu(mode: PartnerStudioMode) {
  const meRoles = useMe().data?.me?.roles;
  const roles = useMemo(() => meRoles ?? [], [meRoles]);
  const held = useMemo(() => [mode], [mode]);
  const autoPods = useFeatureFlag('auto_pods');
  const menu = useStudioMenu(mode, roles, held, autoPods);
  const items = useMemo(() => menu.sections.flatMap((section) => section.items), [menu.sections]);
  return { ...menu, items, roles };
}

/** Opens one of the studio's options the way the Studio menu does. */
export const studioEntry = (mode: PartnerStudioMode, item: StudioOptionItem) => ({ mode, item });
