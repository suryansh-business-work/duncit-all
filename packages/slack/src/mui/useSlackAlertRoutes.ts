import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  slackAlertChanges,
  slackAlertDraft,
  type SlackAlertEvent,
  type SlackAlertPortal,
  type SlackAlertSettings,
} from '../alerts';
import { SEND_SLACK_ALERT_TEST, SLACK_ALERT_SETTINGS, UPDATE_SLACK_ALERT_ROUTES } from './queries';
import { useTranslation } from './useTranslation';

/** The form's values: one channel id per event, '' when the event is off. */
export type SlackAlertFormValues = Record<string, string>;

interface SettingsData {
  slackAlertSettings: SlackAlertSettings;
}
interface UpdateData {
  updateSlackAlertRoutes: SlackAlertSettings;
}
interface TestData {
  sendSlackAlertTest: { ok: boolean; channel: string; ts: string };
}

/**
 * One console's Slack alert routes, as a React Hook Form + Zod form.
 *
 * A channel is valid only when it is Off or one the bot listed. The server
 * checks the same thing; checking here too turns a stale tab into a field error
 * instead of a failed save. Only the events that changed are sent, so two
 * managers editing different events never overwrite each other.
 */
export function useSlackAlertRoutes(portal: SlackAlertPortal, events: readonly SlackAlertEvent[]) {
  const { t } = useTranslation();
  const query = useQuery<SettingsData>(SLACK_ALERT_SETTINGS, {
    variables: { portal },
    fetchPolicy: 'cache-and-network',
  });
  const [update, updateState] = useMutation<UpdateData>(UPDATE_SLACK_ALERT_ROUTES);
  const [sendTest, testState] = useMutation<TestData>(SEND_SLACK_ALERT_TEST);
  // The text is kept after closing: the Snackbar still draws it while it fades out.
  const [notice, setNotice] = useState('');
  const [noticeOpen, setNoticeOpen] = useState(false);
  const say = (text: string) => {
    setNotice(text);
    setNoticeOpen(true);
  };

  const settings = query.data?.slackAlertSettings;
  const routes = useMemo(() => settings?.routes ?? [], [settings]);
  const saved = useMemo(() => slackAlertDraft(events, routes), [events, routes]);

  const schema = useMemo(() => {
    const allowed = new Set((settings?.channels ?? []).map((c) => c.id));
    return z.record(
      z.string(),
      z.string().refine((id) => id === '' || allowed.has(id) || Object.values(saved).includes(id), {
        message: t('slackAlerts.invalidChannel'),
      })
    );
  }, [settings, saved, t]);

  const form = useForm<SlackAlertFormValues>({ resolver: zodResolver(schema), defaultValues: saved });
  const { reset } = form;
  useEffect(() => {
    reset(saved);
  }, [saved, reset]);

  const submit = form.handleSubmit(async (values) => {
    const changes = slackAlertChanges(events, values, saved);
    if (changes.length === 0) return;
    // A rejection is already on screen through `saveError`; caught so it is not
    // also an unhandled promise.
    const ok = await update({ variables: { portal, routes: changes } }).then(
      () => true,
      () => false
    );
    if (ok) say(t('slackAlerts.saved'));
  });

  const test = async (event: SlackAlertEvent) => {
    const result = await sendTest({ variables: { portal, event } }).catch(() => null);
    const sent = result?.data?.sendSlackAlertTest;
    if (!sent?.ok) return;
    // The server posts to the channel it has saved; when this tab's copy is
    // stale (another manager just changed it), name the channel it reported.
    const channel = routes.find((r) => r.event === event)?.channel_name || sent.channel;
    say(t('slackAlerts.testSent', { vars: { channel } }));
  };

  return {
    settings,
    loading: query.loading && !settings,
    error: query.error,
    saved,
    form,
    submit,
    saving: updateState.loading,
    saveError: updateState.error,
    test,
    testing: testState.loading,
    testError: testState.error,
    notice,
    noticeOpen,
    clearNotice: () => setNoticeOpen(false),
  };
}
