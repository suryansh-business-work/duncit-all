import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { startOfDay } from 'date-fns';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';
import { toggleDayKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { DateTimePickerField } from '@/components/venue-availability/DateTimePickerField';
import { dayKeyOf } from '@/components/venue-availability/availability-grid';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { appNow } from '@/utils/app-formatter';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  venueId: string;
  /** The venue's saved leave dates ('yyyy-MM-dd'), from its settings. */
  holidays: readonly string[];
  /** Re-reads the venue once the dates are saved. */
  onSaved: () => void;
}

/**
 * Leaves & Holidays — the RN twin of the Partner app's LeavesSection: the
 * dates the venue stays closed, added one at a time (never a past date) and
 * saved together through `updateVenueSettings { holidays }`, so it works for
 * an approved venue too. Nothing is sent until Save, and Save waits for a change.
 */
export function VenueLeavesCard({ venueId, holidays, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { color: ink, danger, primary } = useThemeColors();
  const [dates, setDates] = useState<string[]>([...holidays]);
  const [picked, setPicked] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const savedKey = holidays.join();
  const dirty = dates.join() !== savedKey;

  // A re-read venue (after this save, or the calendar marking a holiday) is what the list shows.
  useEffect(() => setDates(savedKey ? savedKey.split(',') : []), [savedKey]);

  // The picked day as a key; Add waits for one.
  const pickedKey = picked ? dayKeyOf(picked) : '';

  const add = () => {
    setDates((current) =>
      current.includes(pickedKey) ? current : toggleDayKey(current, pickedKey),
    );
    setPicked(null);
  };

  const save = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await graphqlRequest(
        UpdateVenueSettingsDocument,
        { venue_doc_id: venueId, input: { holidays: dates } },
        { auth: true },
      );
      setFeedback({ ok: true, text: t('partners.venueSetup.leavesSaved') });
      onSaved();
    } catch (e) {
      logs.mobileApp.warn('venueLeaves', 'save', { error: e, venue_id: venueId });
      setFeedback({ ok: false, text: toErrorMessage(e, t('partners.venueSetup.saveFailed')) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceCard gap={spacing.lg} testID="venue-leaves-card">
      <SectionHeader title={t('partners.registerVenuePage.leavesAndHolidays')} />
      <Text fontSize={12} color="$muted">
        {t('partners.venueSetup.leavesIntro')}
      </Text>
      <DateTimePickerField
        testID="venue-leaves-date"
        label={t('partners.registerVenuePage.addALeaveDate')}
        hint={t('partners.registerVenuePage.pickADateThenPressAdd')}
        value={picked}
        onChange={setPicked}
        minDateTime={startOfDay(appNow())}
      />
      <XStack>
        <DuncitButton
          testID="venue-leaves-add"
          label={t('partners.venueSetup.addLeave')}
          icon={<MaterialIcons name="add" size={18} color={ink} />}
          onPress={add}
          disabled={!pickedKey}
          variant="outline"
          tone="neutral"
          size="sm"
        />
      </XStack>
      {dates.length === 0 ? (
        <Text testID="venue-leaves-empty" fontSize={14} color="$muted">
          {t('partners.registerVenuePage.noLeaveDatesYet')}
        </Text>
      ) : (
        <YStack testID="venue-leaves-list">
          {dates.map((date, index) => (
            <XStack
              key={date}
              testID={`venue-leaves-date-${date}`}
              alignItems="center"
              gap={12}
              minHeight={48}
              borderTopWidth={index > 0 ? 1 : 0}
              borderColor="$borderColor"
            >
              <MaterialIcons name="event-busy" size={20} color={primary} />
              <Text flex={1} fontSize={14} fontWeight="600" color="$color">
                {fmt.formatDay(date)}
              </Text>
              <XStack
                testID={`venue-leaves-remove-${date}`}
                role="button"
                aria-label={t('partners.venueSetup.removeDate', {
                  vars: { date: fmt.formatDay(date) },
                })}
                hitSlop={8}
                padding={8}
                onPress={() => setDates((current) => toggleDayKey(current, date))}
              >
                <MaterialIcons name="close" size={18} color={danger} />
              </XStack>
            </XStack>
          ))}
        </YStack>
      )}
      <PinnedActions>
        {feedback ? (
          <Text
            testID="venue-leaves-feedback"
            role={feedback.ok ? 'status' : 'alert'}
            fontSize={13}
            color={feedback.ok ? '$success' : '$danger'}
          >
            {feedback.text}
          </Text>
        ) : null}
        <PrimaryButton
          testID="venue-leaves-save"
          label={saving ? t('shell.common.saving') : t('partners.venueSetup.saveLeaves')}
          onPress={() => fireAndForget(save())}
          disabled={!dirty || saving}
          loading={saving}
        />
      </PinnedActions>
    </SurfaceCard>
  );
}
