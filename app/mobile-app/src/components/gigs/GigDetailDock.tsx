import { useState, type ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { gigViewerAction, type GigJob, type GigViewer } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { GigDock } from './GigDock';
import { GigOwnerActions } from './GigOwnerActions';
import { InterestSheet } from './InterestSheet';

interface Props {
  job: GigJob;
  viewer: Pick<GigViewer, 'is_freelancer'> | null;
  onChanged: (job: GigJob) => void;
  /** Null when there is no contact left to ask for. */
  onReveal: (() => void) | null;
  revealing: boolean;
  revealFailed: boolean;
  /** The room the bar takes over the gig's facts. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * What this viewer can do on this gig, held at the bottom of the screen: manage
 * it, show interest, join as a freelancer first, view the poster's contact, or
 * read that it is closed (shared rule `gigViewerAction`). mWeb twin:
 * @duncit/gig-jobs GigDetailDock.
 */
export function GigDetailDock({
  job,
  viewer,
  onChanged,
  onReveal,
  revealing,
  revealFailed,
  onLayout,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [interestOpen, setInterestOpen] = useState(false);
  const [shared, setShared] = useState(false);
  const action = gigViewerAction(job, viewer);

  const view = onReveal ? (
    <YStack flex={1}>
      <DuncitButton
        label={t('gigJobs.contact.view')}
        variant="soft"
        tone="neutral"
        fullWidth
        loading={revealing}
        disabled={revealing}
        onPress={onReveal}
        testID="gig-contact-view"
      />
    </YStack>
  ) : null;

  let note: string | null = onReveal ? t('gigJobs.contact.hidden') : null;
  let main: ReactNode = null;
  if (action === 'MANAGE') main = <GigOwnerActions job={job} onChanged={onChanged} />;
  if (action === 'CONTACT_SHARED' && shared) note = t('gigJobs.interest.sent');
  if (action === 'CLOSED') note = t('gigJobs.detail.closed');
  if (action === 'JOIN_AS_FREELANCER') {
    note = t('gigJobs.interest.joinBody');
    main = (
      <DuncitButton
        label={t('gigJobs.interest.joinCta')}
        fullWidth
        onPress={() => navigation.navigate('FreelancerProfile')}
        testID="gig-join-freelancer"
      />
    );
  }
  if (action === 'INTEREST') {
    note = t('gigJobs.detail.interestNote');
    main = (
      <DuncitButton
        label={t('gigJobs.interest.cta')}
        fullWidth
        onPress={() => setInterestOpen(true)}
        testID="gig-interest-open"
      />
    );
  }
  // Their contact is already on the page: nothing left to do here.
  if (!note && !main && !view) return null;

  return (
    <GigDock onLayout={onLayout}>
      {note ? (
        <Text
          role="status"
          fontSize={12.5}
          color="$muted"
          textAlign="center"
          testID="gig-dock-note"
        >
          {note}
        </Text>
      ) : null}
      {revealFailed ? (
        <Text role="alert" fontSize={13} color="$danger" testID="gig-contact-reveal-error">
          {t('gigJobs.contact.viewFailed')}
        </Text>
      ) : null}
      {view || main ? (
        <XStack gap={8} alignItems="flex-start">
          {view}
          {main ? <YStack flex={1}>{main}</YStack> : null}
        </XStack>
      ) : null}
      {action === 'INTEREST' ? (
        <InterestSheet
          job={job}
          open={interestOpen}
          onClose={() => setInterestOpen(false)}
          onShared={(next) => {
            setShared(true);
            onChanged(next);
          }}
        />
      ) : null}
    </GigDock>
  );
}
