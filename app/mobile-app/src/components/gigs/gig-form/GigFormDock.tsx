import type { LayoutChangeEvent } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { gigFormNextKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { GigDock } from '../GigDock';

interface Props {
  step: number;
  editing: boolean;
  busy: boolean;
  onForward: () => void;
  onCancel: () => void;
  onPrevious: () => void;
  /** The room the bar takes over the form. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/** Cancel or Back on the left, the way forward on the right, held at the bottom. mWeb twin: GigFormDock. */
export function GigFormDock({
  step,
  editing,
  busy,
  onForward,
  onCancel,
  onPrevious,
  onLayout,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const nextKey = gigFormNextKey(step);
  const done = editing ? t('gigJobs.form.submitEdit') : t('gigJobs.form.submitCreate');

  return (
    <GigDock onLayout={onLayout}>
      <XStack gap={8}>
        <DuncitButton
          label={step === 0 ? t('gigJobs.form.cancel') : t('gigJobs.form.previous')}
          variant="ghost"
          tone="neutral"
          size="lg"
          disabled={busy}
          onPress={step === 0 ? onCancel : onPrevious}
          testID="gig-form-back"
        />
        <YStack flex={1}>
          <DuncitButton
            label={nextKey ? t(nextKey) : done}
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy}
            onPress={onForward}
            testID="gig-form-submit"
          />
        </YStack>
      </XStack>
    </GigDock>
  );
}
