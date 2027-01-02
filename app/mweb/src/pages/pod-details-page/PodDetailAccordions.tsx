import { useState, type ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import PodAccordion from '../../components/pod-details/PodAccordion';
import PodClubSection from '../../components/pod-details/PodClubSection';
import PodAboutSection from '../../components/pod-details/PodAboutSection';
import PodChipList from '../../components/pod-details/PodChipList';
import PodClubAdminsSection from '../../components/pod-details/PodClubAdminsSection';
import PodHostsSection from '../../components/pod-details/PodHostsSection';
import PodPlaceChargesSection from '../../components/pod-details/PodPlaceChargesSection';
import PodPaymentDetailsSection from '../../components/pod-details/PodPaymentDetailsSection';
import SectionHeader from '../../components/SectionHeader';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  pod: any;
  club: any;
  hosts: any[];
  isFree: boolean;
  priceCompute: any;
  categoryCrumbs: readonly string[];
  /** The page's own cards between the hosts and the club: the shop, the booking terms. */
  children?: ReactNode;
}

/** One section, always open: its title over its content. */
function OpenSection({ id, title, children }: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <Stack component="section" data-testid={`pod-section-${id}`} spacing={AIRY.title}>
      <SectionHeader testId={`pod-section-${id}-header`} title={title} />
      {children}
    </Stack>
  );
}

/** Everything under the pod's ticket: about, what it offers, its hosts, then the
 * page's own cards, its club, and the details that open from a row (payment,
 * club admins, terms, charges). Native twin: details/PodAccordions. */
export default function PodDetailAccordions({
  pod,
  club,
  hosts,
  isFree,
  priceCompute,
  categoryCrumbs,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const offers: string[] = pod.what_this_pod_offers ?? [];
  const perks: string[] = pod.available_perks ?? [];
  const charges = pod.place_charges ?? [];
  const paymentTerms = pod.payment_terms?.trim();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const row = (id: string, title: string, content: ReactNode) => (
    <PodAccordion
      id={id}
      plain
      title={title}
      expanded={!!expanded[id]}
      onChange={(open) => setExpanded((prev) => ({ ...prev, [id]: open }))}
    >
      {content}
    </PodAccordion>
  );

  return (
    <Stack data-testid="pod-detail-accordions" spacing={AIRY.section} sx={RISE_CHILDREN_SX}>
      <OpenSection id="about" title={t('mweb.podDetails.sectionAbout')}>
        <PodAboutSection description={pod.pod_description} info={pod.pod_info} />
      </OpenSection>
      {offers.length > 0 && (
        <OpenSection id="offers" title={t('mweb.podDetails.sectionOffers')}>
          <PodChipList items={offers} tint="accent" />
        </OpenSection>
      )}
      {perks.length > 0 && (
        <OpenSection id="perks" title={t('mweb.podDetails.sectionPerks')}>
          <PodChipList items={perks} tint="success" />
        </OpenSection>
      )}
      <OpenSection id="hosts" title={t('mweb.podDetails.sectionHosts')}>
        <PodHostsSection hosts={hosts} />
      </OpenSection>
      {children}
      <OpenSection id="club" title={t('mweb.podDetails.sectionClub')}>
        <PodClubSection club={club} categoryCrumbs={categoryCrumbs} />
      </OpenSection>
      <Box>
        {row(
          'payment',
          t('mweb.podDetails.sectionPayment'),
          <PodPaymentDetailsSection
            amount={Number(pod.pod_amount) || 0}
            isFree={isFree}
            priceCompute={priceCompute}
            venueDue={Number(pod.mandatory_charges_total) || 0}
          />,
        )}
        {row(
          'clubAdmins',
          t('mweb.podDetails.sectionClubAdmins'),
          <PodClubAdminsSection admins={pod.club?.club_admins ?? []} />,
        )}
        {paymentTerms &&
          row(
            'terms',
            t('mweb.podDetails.sectionTerms'),
            <Box sx={{ whiteSpace: 'pre-wrap', fontSize: 14, color: 'text.secondary' }}>{paymentTerms}</Box>,
          )}
        {charges.length > 0 &&
          row('charges', t('mweb.podDetails.sectionCharges'), <PodPlaceChargesSection charges={charges} />)}
      </Box>
    </Stack>
  );
}
