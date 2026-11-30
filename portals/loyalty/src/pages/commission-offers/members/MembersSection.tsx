import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useTableRows } from '../../../lib/useTableRows';
import AddMembersForm from '../add-members';
import {
  ADD_COMMISSION_OFFER_MEMBERS,
  COMMISSION_OFFER_GROUPS,
  COMMISSION_OFFER_MEMBERS_TABLE,
  REMOVE_COMMISSION_OFFER_MEMBER,
  RESEND_COMMISSION_OFFER_MESSAGES,
  type AddMembersInput,
  type CommissionOffer,
  type OfferGroups,
  type OfferMember,
} from '../queries';
import MembersTable from './MembersTable';

const NO_GROUPS: OfferGroups = { groups: [], audience_lists: [] };

/** The server says exactly why a write was refused; the fallback is for a dropped connection. */
const messageOf = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

interface Props {
  offer: CommissionOffer;
  canWrite: boolean;
}

/** Who the campaign was given to: add more at any time until it ends, take one off, or send a message again. */
export default function MembersSection({ offer, canWrite }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const canAct = canWrite && offer.state !== 'ENDED';
  const { fetchRows } = useTableRows<OfferMember>(COMMISSION_OFFER_MEMBERS_TABLE, 'commissionOfferMembersTable', { offer_id: offer.id });
  const groups = useQuery<{ commissionOfferGroups: OfferGroups }>(COMMISSION_OFFER_GROUPS, { skip: !open, fetchPolicy: 'network-only' });
  const [add, adding] = useMutation<{ addCommissionOfferMembers: { matched: number; added: number } }>(ADD_COMMISSION_OFFER_MEMBERS);
  const [remove] = useMutation(REMOVE_COMMISSION_OFFER_MEMBER);
  const [resend] = useMutation(RESEND_COMMISSION_OFFER_MESSAGES);

  const run = useCallback(
    async (action: () => Promise<unknown>, done: string) => {
      try {
        await action();
        notifySuccess(done);
        refetchRef.current?.();
      } catch (e) {
        notifyError(messageOf(e, t('loyalty.commissionOffers.saveError')));
      }
    },
    [t]
  );

  const submitAdd = async (input: AddMembersInput) => {
    setAddError(null);
    try {
      const res = await add({ variables: { id: offer.id, input } });
      const { matched = 0, added = 0 } = res.data?.addCommissionOfferMembers ?? {};
      notifySuccess(t('loyalty.commissionOffers.added', { vars: { added, matched } }));
      setOpen(false);
      refetchRef.current?.();
    } catch (e) {
      setAddError(messageOf(e, t('loyalty.commissionOffers.saveError')));
    }
  };

  const onRemove = useCallback(
    async (member: OfferMember) => {
      const ok = await confirm({
        title: t('loyalty.commissionOffers.removeTitle'),
        message: t('loyalty.commissionOffers.removeBody', { vars: { name: member.venue_name || member.name } }),
        confirmLabel: t('loyalty.commissionOffers.removeCta'),
        cancelLabel: t('loyalty.commissionOffers.cancel'),
        destructive: true,
      });
      if (ok) await run(() => remove({ variables: { member_id: member.id } }), t('loyalty.commissionOffers.removed'));
    },
    [confirm, remove, run, t]
  );

  const onResend = useCallback(
    (member: OfferMember) => run(() => resend({ variables: { member_id: member.id } }), t('loyalty.commissionOffers.resent')),
    [resend, run, t]
  );

  return (
    <SectionCard
      title={t('loyalty.commissionOffers.membersTitle')}
      subtitle={t('loyalty.commissionOffers.membersSubtitle')}
      action={
        canAct ? (
          <DuncitButton variant="contained" startIcon={<GroupAddIcon />} onClick={() => setOpen(true)} data-testid="offer-add-members">
            {t('loyalty.commissionOffers.addCta')}
          </DuncitButton>
        ) : undefined
      }
    >
      <MembersTable
        fetchRows={fetchRows}
        refetchRef={refetchRef}
        canAct={canAct}
        canResend={offer.status === 'ACTIVE'}
        onRemove={onRemove}
        onResend={onResend}
      />
      <AddMembersForm
        open={open}
        offerId={offer.id}
        messagesNow={offer.status === 'ACTIVE'}
        groups={groups.data?.commissionOfferGroups ?? NO_GROUPS}
        busy={adding.loading}
        errorMessage={addError ?? (groups.error ? t('loyalty.commissionOffers.groupsError') : null)}
        onCancel={() => setOpen(false)}
        onSubmit={submitAdd}
      />
    </SectionCard>
  );
}
