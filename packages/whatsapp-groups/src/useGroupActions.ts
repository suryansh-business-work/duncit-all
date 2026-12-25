import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { TypedDocumentNode } from '@apollo/client';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import type { PeopleAction } from './group-forms';
import {
  WA_ADD_MEMBERS,
  WA_DEMOTE_ADMINS,
  WA_POST_TO_GROUP,
  WA_PROMOTE_ADMINS,
  WA_REMOVE_MEMBERS,
  WA_RENAME_GROUP,
  WA_RESET_INVITE,
  WA_SET_GROUP_DESCRIPTION,
  WA_SET_GROUP_PICTURE,
} from './queries';

type Ref = { account_key: string; group_jid: string };

/**
 * Everything a person does to one group, each on WhatsApp at once: a change
 * that takes something away asks first, every answer is said out loud, and a
 * refusal keeps WhatsApp's own reason.
 */
export function useGroupActions(ref: Ref) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function run<R, I>(document: TypedDocumentNode<R, { input: I }>, input: I, confirmText?: string): Promise<R | null | undefined> {
    if (confirmText && !(await confirm({ title: t('marketing.waHub.confirmTitle'), message: confirmText, destructive: true, confirmLabel: t('marketing.waHub.confirm') }))) return null;
    setBusy(true);
    try {
      const { data } = await client.mutate({ mutation: document, variables: { input } });
      setBusy(false);
      notifySuccess(t('marketing.waHub.done'));
      return data;
    } catch (error) {
      setBusy(false);
      notifyError(t('marketing.waHub.failed', { vars: { reason: parseApiError(error) } }));
      return null;
    }
  }

  const PEOPLE: Record<PeopleAction, (phones: string[]) => Promise<unknown>> = {
    add: (phones) => run(WA_ADD_MEMBERS, { ...ref, phones }),
    remove: (phones) => run(WA_REMOVE_MEMBERS, { ...ref, phones }, t('marketing.waHub.confirmRemove')),
    promote: (phones) => run(WA_PROMOTE_ADMINS, { ...ref, phones }),
    demote: (phones) => run(WA_DEMOTE_ADMINS, { ...ref, phones }, t('marketing.waHub.confirmDemote')),
  };

  return {
    busy,
    people: async (action: PeopleAction, phones: string[]) => {
      await PEOPLE[action](phones);
    },
    rename: async (text: string) => {
      await run(WA_RENAME_GROUP, { ...ref, text });
    },
    describe: async (text: string) => {
      await run(WA_SET_GROUP_DESCRIPTION, { ...ref, text });
    },
    picture: async (url: string) => {
      await run(WA_SET_GROUP_PICTURE, { ...ref, url });
    },
    /** Whether the post went out: a refused one stays in the form. */
    post: async (post: { text: string; image_url: string }) => {
      const data = await run(WA_POST_TO_GROUP, { ...ref, ...post });
      const row = data?.waPostToGroup;
      if (row?.status === 'FAILED') notifyError(t('marketing.waHub.failed', { vars: { reason: row.error } }));
      return Boolean(data) && row?.status !== 'FAILED';
    },
    resetInvite: async (): Promise<string | null> => {
      const data = await run(WA_RESET_INVITE, ref, t('marketing.waHub.confirmReset'));
      return data?.waResetGroupInviteLink ?? null;
    },
  };
}
