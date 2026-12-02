import { useCallback, useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { useWaAction } from '@/features/wa/useWaAction';
import type { WaGroupPeopleAction, WaGroupPostValues } from '@/forms/wa-group';
import {
  CrmAppWaAddGroupMembersDocument,
  CrmAppWaDemoteGroupAdminsDocument,
  CrmAppWaGroupInviteLinkDocument,
  CrmAppWaPostToGroupDocument,
  CrmAppWaPromoteGroupAdminsDocument,
  CrmAppWaRemoveGroupMembersDocument,
  CrmAppWaRenameGroupDocument,
  CrmAppWaResetGroupInviteLinkDocument,
  CrmAppWaSetGroupDescriptionDocument,
  CrmAppWaSetGroupPictureDocument,
} from '@/graphql/waGroupAdmin';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

const SCOPE = 'crm-app/WaGroup';

export interface WaGroupRef {
  account_key: string;
  group_jid: string;
}

/** A change that takes something away, waiting for the person to say yes. */
export interface Pending {
  message: string;
  action: string;
  work: () => Promise<void>;
}

type PeopleInput = WaGroupRef & { phones: string[] };

const PEOPLE: Record<WaGroupPeopleAction, (input: PeopleInput) => Promise<unknown>> = {
  add: (input) => gqlRequest(CrmAppWaAddGroupMembersDocument, { input }),
  remove: (input) => gqlRequest(CrmAppWaRemoveGroupMembersDocument, { input }),
  promote: (input) => gqlRequest(CrmAppWaPromoteGroupAdminsDocument, { input }),
  demote: (input) => gqlRequest(CrmAppWaDemoteGroupAdminsDocument, { input }),
};

/**
 * Everything a person does to one group, as the portal panel does it: each on
 * WhatsApp at once, taking people out or their admin away and a new invite
 * link ask first, and a refusal keeps WhatsApp's own reason.
 */
export function useGroupAdmin(ref: WaGroupRef) {
  const { t } = useTranslation();
  const { run, busy, error, clearError } = useWaAction('WaGroup');
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [invite, setInvite] = useState<string | null>(null);

  const act = useCallback(
    async (action: string, work: () => Promise<void>) => {
      setDone(false);
      const ok = await run(action, work);
      if (ok) haptics.success();
      setDone(ok);
      return ok;
    },
    [run],
  );
  const ask = (message: string, action: string, work: () => Promise<void>) => {
    clearError();
    setPending({ message, action, work });
  };

  const people = async (action: WaGroupPeopleAction, phones: string[]) => {
    const work = async () => {
      await PEOPLE[action]({ ...ref, phones });
    };
    if (action === 'remove') ask(t('marketing.waHub.confirmRemove'), action, work);
    else if (action === 'demote') ask(t('marketing.waHub.confirmDemote'), action, work);
    else await act(action, work);
  };

  return {
    busy: busy !== null,
    error: error ? t('marketing.waHub.failed', { vars: { reason: error } }) : null,
    done,
    pending,
    invite,
    people,
    post: async (post: WaGroupPostValues) => {
      await act('post', async () => {
        const { waPostToGroup } = await gqlRequest(CrmAppWaPostToGroupDocument, {
          input: { ...ref, ...post },
        });
        // The gateway took the call but WhatsApp did not deliver it: say so in its words.
        if (waPostToGroup?.status === 'FAILED') throw new Error(waPostToGroup.error);
      });
    },
    rename: async (text: string) => {
      await act('rename', async () => {
        await gqlRequest(CrmAppWaRenameGroupDocument, { input: { ...ref, text } });
      });
    },
    describe: async (text: string) => {
      await act('describe', async () => {
        await gqlRequest(CrmAppWaSetGroupDescriptionDocument, { input: { ...ref, text } });
      });
    },
    picture: async (url: string) => {
      await act('picture', async () => {
        await gqlRequest(CrmAppWaSetGroupPictureDocument, { input: { ...ref, url } });
      });
    },
    showInvite: async () => {
      await run('showInvite', async () => {
        const { waGroupInviteLink } = await gqlRequest(CrmAppWaGroupInviteLinkDocument, {
          input: ref,
        });
        setInvite(waGroupInviteLink);
      });
    },
    resetInvite: () =>
      ask(t('marketing.waHub.confirmReset'), 'resetInvite', async () => {
        const { waResetGroupInviteLink } = await gqlRequest(CrmAppWaResetGroupInviteLinkDocument, {
          input: ref,
        });
        setInvite(waResetGroupInviteLink);
      }),
    /** Yes to the change waiting in the dialog; the dialog closes once it is done. */
    confirm: ({ action, work }: Pending) => {
      fireAndForget(
        act(action, work).then(() => setPending(null)),
        logs.crmApp,
        SCOPE,
        action,
      );
    },
    cancel: () => setPending(null),
  };
}
