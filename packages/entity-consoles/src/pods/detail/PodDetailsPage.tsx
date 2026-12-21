import {
  PodDetailsPage as SharedPodDetails,
  type PodDetailsActions,
  type PodDetailsBanner,
  type PodDetailsViewProps,
} from '@duncit/pod-details';
import PodCouponsSection from './PodCouponsSection';
import PodRentalsSection from './PodRentalsSection';
import PodCancellationRiskSection from './PodCancellationRiskSection';
import RevokeCancellationAction from '../list/revoke-cancellation';
import PodVisibilityAction from './PodVisibilityAction';
import { PodTestEventAction, PodTestEventBanner } from './PodTestEvent';
import { PodHiddenBanner } from '../../shared/visibility/VisibilityViews';

/** Where Back goes. Omitted, it is the pods list; the clubs console sends it to
 * the pod's own club instead. */
type AdminPodDetailsProps = Pick<PodDetailsViewProps, 'backTo' | 'backLabel'>;

/** The cancellation-risk report, above everything else on the page — it
 * renders nothing for a pod that is not at risk. Admin is the one console the
 * `podCancellationRisk` query answers, so the section lives here. */
const renderRiskBanner: PodDetailsBanner = (pod) => (
  <>
    <PodHiddenBanner pod={pod} />
    <PodTestEventBanner isTest={!!pod.is_test} />
    <PodCancellationRiskSection podId={pod.id} cancelled={pod.is_deleted} />
  </>
);

/** Admin's own pod editor. Passed explicitly rather than left to a default in
 * the shared package: the route belongs to this portal, and a console without
 * one must be able to render the page with no Edit button at all. */
const editTo = (podId: string) => `/pods/${podId}/edit`;

/** The footer the shared view calls with the pod it loaded — hoisted to module
 * scope so React keeps one component identity across renders (S6478). */
const renderCouponsFooter: NonNullable<PodDetailsViewProps['footer']> = (pod) => (
  <>
    <PodRentalsSection podId={pod.id} editTo={editTo(pod.id)} />
    <PodCouponsSection podId={pod.id} podTitle={pod.pod_title} />
  </>
);

/** A cancelled pod is the only one with anything to revoke, and admin is the
 * only console the mutation accepts — so the action is passed in here rather
 * than living in the shared view. */
const renderPodActions: PodDetailsActions = (pod) => (
  <>
    <PodVisibilityAction podId={pod.id} podTitle={pod.pod_title} hidden={!!pod.is_hidden} />
    <PodTestEventAction podId={pod.id} podTitle={pod.pod_title} isTest={!!pod.is_test} />
    {pod.is_deleted && <RevokeCancellationAction podId={pod.id} podTitle={pod.pod_title} />}
  </>
);

/** Admin is the one portal with user pages, so it is the one that links a club
 * admin's name through to theirs. */
const userTo = (userId: string) => `/users/${userId}`;

/** Admin's pod detail — the shared view at ADMIN scope (its default).
 *
 * The view lives in @duncit/pod-details so Club Admin renders exactly the same
 * page for the pods of the club they administer (rule 40). Offer codes stay
 * here: the coupons console itself lives in the Loyalty portal, but the codes
 * of ONE pod belong on that pod, so the section is injected as the footer
 * rather than widening the shared view. */
export default function AdminPodDetailsPage({ backTo, backLabel }: Readonly<AdminPodDetailsProps>) {
  return (
    <SharedPodDetails
      backTo={backTo}
      backLabel={backLabel}
      userTo={userTo}
      editTo={editTo}
      actions={renderPodActions}
      banner={renderRiskBanner}
      footer={renderCouponsFooter}
    />
  );
}
