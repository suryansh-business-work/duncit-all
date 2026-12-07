import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { IconButton } from '@/components/mobile/IconButton';
import { isLeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { usePostCallStore } from '@/stores/postCall.store';
import { PostCallLead } from './PostCallLead';
import { PostCallSummary } from './PostCallSummary';
import { syncPostCall, type SaveState } from './postCallSave';

/**
 * After a call with a CRM contact: the call is saved to the lead's
 * communication log (with the phone's recording, transcribed in the CRM), and
 * the person moves the lead on and notes what was said while it is fresh.
 * Close (the header's X or the button at the bottom, always in reach) or the
 * back button leaves it, and the call is never offered again.
 */
export function PostCallScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const pending = usePostCallStore((s) => s.pending);
  const [save, setSave] = useState<SaveState>('saving');

  useEffect(() => {
    if (!usePostCallStore.getState().pending) usePostCallStore.getState().collect();
    syncPostCall(usePostCallStore.getState().pending)
      .then(setSave)
      .catch(() => setSave('retrying'));
    // However the screen is left, this call is done with.
    return () => usePostCallStore.getState().dismiss();
  }, []);

  const close = useCallback(() => {
    usePostCallStore.getState().dismiss();
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Tabs', { screen: 'Home' });
  }, [navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerBackVisible: false,
      headerRight: () => (
        <IconButton
          icon={{ name: 'close' }}
          label={t('crmApp.postCall.close')}
          color={theme.onPrimary?.val}
          onPress={close}
          testID="post-call-close-top"
        />
      ),
    });
  }, [navigation, t, theme.onPrimary?.val, close]);

  const who = pending?.leadName || pending?.number || t('crmApp.postCall.unknown');
  const kind = pending?.entityType;
  const leadId = pending?.leadId;
  const lead =
    isLeadKind(kind) && leadId ? { kind, id: leadId, name: pending?.leadName ?? who } : null;

  return (
    <FormLayout
      footer={
        <DuncitButton
          label={t('crmApp.postCall.close')}
          onPress={close}
          variant={lead ? 'outline' : 'solid'}
          testID="post-call-close"
          fullWidth
        />
      }
    >
      <PostCallSummary pending={pending} who={who} save={save} />
      {lead ? (
        <PostCallLead key={`${lead.id}:${pending?.startedAt}`} lead={lead} onSaved={close} />
      ) : null}
    </FormLayout>
  );
}
