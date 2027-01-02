import { useEffect, useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { DIAL_CODE, PHONE_INTL } from '@duncit/regex';
import SlotPicker from './SlotPicker';
import { MEETING_SLOTS, type MeetingSlot, type SurveyKind } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

const MEETING_ME = gql`
  query MeetingMe {
    me {
      user_id
      full_name
      phone_number
      phone_extension
    }
  }
`;

export interface MeetingInput {
  requested_at: string;
  notes?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
}

interface Props {
  kind: SurveyKind;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: MeetingInput) => void;
  /** The pinned bar's Back: the gate's previous step, as its header arrow. */
  onBack: () => void;
}

/** Final gate step: pick an open onboarding slot (booked ones — including the
 * user's own bookings in other onboarding flows — are disabled). */
export default function MeetingForm({ kind, submitting, error: submitError, onSubmit, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ meetingSlots: MeetingSlot[] }>(MEETING_SLOTS, {
    variables: { kind },
    fetchPolicy: 'network-only',
  });
  // USER_INFO already holds these fields, so this answers from the cache.
  const { data: meData } = useQuery<any>(MEETING_ME, { fetchPolicy: 'cache-first' });
  const [slot, setSlot] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [typedExt, setTypedExt] = useState('+91');
  const [typedPhone, setTypedPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // The contact phone is the profile's, read-only — and typed here when the
  // profile has none, since an account need not carry a number. Name is
  // prefilled but editable when the profile has none.
  const me = meData?.me;
  const profilePhone = me?.phone_number?.trim() || '';
  const contactExt = profilePhone ? me?.phone_extension?.trim() || '' : typedExt.trim();
  const contactPhone = profilePhone || typedPhone.trim();
  useEffect(() => {
    if (me?.full_name) setName(me.full_name);
    // Prefill the name once when the profile lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const slots = useMemo(() => data?.meetingSlots ?? [], [data]);

  const submit = () => {
    if (!slot) { setFormError('Pick an available slot.'); return; }
    // The team calls this number, so a typed one has to be a real one.
    if (!profilePhone && !(DIAL_CODE.test(contactExt) && PHONE_INTL.test(contactPhone))) {
      setFormError(t('mweb.checkout.validation.phoneInvalid'));
      return;
    }
    setFormError(null);
    onSubmit({
      requested_at: slot,
      notes: notes || null,
      contact_name: name || null,
      contact_phone: `${contactExt} ${contactPhone}`.trim(),
    });
  };

  if (loading && !data) {
    return (
      <Box data-testid="slots-loading" sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
        <CircularProgress size={24} />
      </Box>
    );
  }
  if (error) return <Alert data-testid="meeting-error" severity="error">{error.message}</Alert>;
  if (slots.length === 0) {
    return <Alert data-testid="slots-empty" severity="info">{t('mweb.surveyGate.noSlotsAreOpenRightNow')}</Alert>;
  }

  return (
    <Stack data-testid="meeting-form" spacing={2}>
      <SlotPicker slots={slots} value={slot} onChange={setSlot} />

      <TextField
        size="small"
        data-testid="meeting-name-field"
        label={t('mweb.common.yourName')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        disabled={!!me?.full_name}
        helperText={me?.full_name ? 'From your profile.' : undefined}
        fullWidth
        slotProps={{ htmlInput: { 'data-testid': 'meeting-name' } }}
      />
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          label="Ext."
          data-testid="meeting-ext-field"
          value={profilePhone ? contactExt : typedExt}
          onChange={(e) => setTypedExt(e.target.value)}
          disabled={!!profilePhone}
          sx={{ width: 96 }}
          slotProps={{ htmlInput: { 'data-testid': 'meeting-ext', readOnly: !!profilePhone } }}
        />
        <TextField
          size="small"
          label={t('mweb.common.phone')}
          data-testid="meeting-phone-field"
          type="tel"
          autoComplete="tel-national"
          value={profilePhone || typedPhone}
          onChange={(e) => setTypedPhone(e.target.value)}
          disabled={!!profilePhone}
          helperText={profilePhone ? t('mweb.surveyGate.fromYourProfile') : undefined}
          fullWidth
          slotProps={{ htmlInput: { 'data-testid': 'meeting-phone', readOnly: !!profilePhone } }}
        />
      </Stack>
      <TextField
        size="small"
        data-testid="meeting-notes-field"
        label={t('mweb.surveyGate.anythingWeShouldKnowOptional')}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        multiline
        minRows={2}
        fullWidth
        slotProps={{ htmlInput: { 'data-testid': 'meeting-notes' } }}
      />
      <PinnedAction testId="meeting-form-bar">
        {(formError || submitError) && (
          <Alert data-testid="meeting-form-error" severity="warning">{formError ?? submitError}</Alert>
        )}
        <Stack direction="row" spacing={1.5}>
          <Box sx={{ flex: 1, display: 'flex' }}>
            <DuncitButton
              data-testid="meeting-back"
              color="inherit"
              size="large"
              fullWidth
              onClick={onBack}
              disabled={submitting}
              sx={{ bgcolor: 'var(--duncit-soft, transparent)' }}
            >
              {t('mweb.common.back')}
            </DuncitButton>
          </Box>
          <Box sx={{ flex: 2, display: 'flex' }}>
            <DuncitButton
              data-testid="primary-action"
              variant="contained"
              size="large"
              fullWidth
              onClick={submit}
              disabled={submitting}
            >
              {submitting ? 'Booking…' : 'Book this slot'}
            </DuncitButton>
          </Box>
        </Stack>
      </PinnedAction>
    </Stack>
  );
}
