import PodLinkRows from './PodLinkRows';
import ActionMenuItem from './ActionMenuItem';
import type { HostPodMenuItemsProps } from './types';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import { hostPodActionList, type HostPodActionKey } from '../host-pod-action-list';

export type { HostPodMenuItemsProps } from './types';

/** The actions that sit under the pod's two links. Asking for a different host
 * stays above Cancel: it keeps the pod and everyone's seat. */
const AFTER_LINKS: ReadonlySet<HostPodActionKey> = new Set([
  'club-admin',
  'request-change',
  'cancel',
]);

/** The rows inside the host's overflow menu. */
export default function HostPodActionsItems(props: Readonly<HostPodMenuItemsProps>) {
  const { labels } = useHostPodActionsConfig();
  const actions = hostPodActionList(props, labels);
  const row = (action: (typeof actions)[number]) => (
    <ActionMenuItem key={action.key} action={action} podId={props.podId} pick={props.pick} />
  );

  return (
    <>
      {actions.filter((action) => !AFTER_LINKS.has(action.key)).map(row)}
      <PodLinkRows {...props} />
      {actions.filter((action) => AFTER_LINKS.has(action.key)).map(row)}
    </>
  );
}
