import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';

import { renderBrandScreens } from '@/navigation/RootNavigator/brandScreens';
import { renderCoreScreens } from '@/navigation/RootNavigator/coreScreens';
import { renderDiscoveryScreens } from '@/navigation/RootNavigator/discoveryScreens';
import { renderStudioScreens } from '@/navigation/RootNavigator/studioScreens';

/** Each studio's "all options" route — a studio app answers it with its Studio tab. */
export const OPTIONS_ROUTES: readonly string[] = Object.values(STUDIO_OPTIONS_ENTRY).map(
  (entry) => entry.route,
);

/**
 * The routes a studio app answers itself: `Home` (its own tabs), `Menu` (the
 * header avatar → its Account tab) and the four Options routes (its Studio
 * tab). The member app's registration of each is left out.
 */
export const OWN_ROUTES: ReadonlySet<string> = new Set(['Home', 'Menu', ...OPTIONS_ROUTES]);

type ScreenElement = ReactElement<{ name: string }>;

const isScreen = (node: unknown): node is ScreenElement =>
  isValidElement<{ name?: unknown }>(node) && typeof node.props.name === 'string';

/**
 * Every screen the member app's signed-in stack registers, exactly as it
 * registers it — same route names, same components, same Admin-flag, role and
 * product gates — less the routes this app answers itself. A studio app is the
 * member app's screens around its own shell, so any link a member screen
 * follows (a pod, a chat, checkout, a host's profile) opens here too, and a
 * screen added to the member app reaches every studio app with no change here.
 */
export function memberScreens(): ScreenElement[] {
  const sets = [
    renderCoreScreens(),
    renderDiscoveryScreens(),
    renderStudioScreens(),
    renderBrandScreens(),
  ];
  return sets
    .flatMap((set: ReactElement<{ children?: ReactNode }>) => Children.toArray(set.props.children))
    .filter(isScreen)
    .filter((screen) => !OWN_ROUTES.has(screen.props.name))
    .map((screen) => cloneElement(screen, { key: screen.props.name }));
}
