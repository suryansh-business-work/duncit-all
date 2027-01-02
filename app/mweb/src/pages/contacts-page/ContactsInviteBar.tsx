import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar from '../../components/PinnedBottomBar';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  selectedCount: number;
  busy: boolean;
  onInviteSelected: () => void;
}

/** The button that sends the ticked invites, pinned to the foot of the invite
 * list. Each row carries its own Invite; what a press did is said in a toast.
 * Twin of native `ContactsInviteBar` (rule 27). */
export default function ContactsInviteBar({ selectedCount, busy, onInviteSelected }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <PinnedBottomBar testId="contacts-invite-bar">
      <DuncitButton
        variant="contained"
        size="large"
        fullWidth
        disabled={selectedCount === 0}
        loading={busy}
        onClick={onInviteSelected}
        data-testid="contacts-invite-selected"
      >
        {t('mweb.contacts.inviteSelected', { vars: { count: selectedCount } })}
      </DuncitButton>
    </PinnedBottomBar>
  );
}
