import { FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import type { FeedbackVisit } from './queries';

interface Props {
  visits: readonly FeedbackVisit[];
  value: string;
  onChange: (experienceId: string) => void;
}

/** Which visit the feedback is about: every pod here Duncit saw the guest check in to, still inside the window. */
export default function VisitPicker({ visits, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <FormControl component="fieldset" data-testid="venue-feedback-visits">
      <FormLabel component="legend" sx={{ fontWeight: 600, color: 'text.primary', mb: 1 }}>
        {t('venueFeedback.form.pick')}
      </FormLabel>
      <RadioGroup name="venue-feedback-visit" value={value} onChange={(event) => onChange(event.target.value)}>
        {visits.map((visit) => (
          <FormControlLabel
            key={visit.experience_id}
            value={visit.experience_id}
            control={<Radio />}
            data-testid={`venue-feedback-visit-${visit.experience_id}`}
            label={
              <Stack>
                <Typography variant="body2">{visit.title}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {formatDateTime(visit.at)}
                </Typography>
              </Stack>
            }
          />
        ))}
      </RadioGroup>
    </FormControl>
  );
}
