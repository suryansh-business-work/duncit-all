import { useState } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, FormControl, FormControlLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import { ATTENDEE_NAME_DISPLAYS, ATTENDEE_NAME_LABEL_KEY, attendeeNameDisplayOf, type AttendeeNameDisplayChoice } from '@duncit/utils';
import IconDisc from './IconDisc';
import { useTranslation } from '../../i18n/useTranslation';

export const MY_ATTENDEE_NAME_DISPLAY: TypedDocumentNode<{ myAttendeeNameDisplay: AttendeeNameDisplayChoice }, Record<string, never>> = gql`
  query MyAttendeeNameDisplay {
    myAttendeeNameDisplay
  }
`;

export const SET_MY_ATTENDEE_NAME_DISPLAY: TypedDocumentNode<{ setMyAttendeeNameDisplay: AttendeeNameDisplayChoice }, { display: AttendeeNameDisplayChoice }> = gql`
  mutation SetMyAttendeeNameDisplay($display: AttendeeNameDisplay!) {
    setMyAttendeeNameDisplay(display: $display)
  }
`;

/**
 * How you are named when a club posts who is coming to a pod in its WhatsApp
 * group: first name (the default), full name, or not at all. The native app
 * shows the same three choices (components/account/AttendeeNameCard.tsx).
 */
export default function AttendeeNameCard() {
  const { t } = useTranslation();
  const { data } = useQuery(MY_ATTENDEE_NAME_DISPLAY, { fetchPolicy: 'cache-and-network' });
  const [save, { loading }] = useMutation(SET_MY_ATTENDEE_NAME_DISPLAY, { refetchQueries: [{ query: MY_ATTENDEE_NAME_DISPLAY }] });
  const [failed, setFailed] = useState(false);
  const current = attendeeNameDisplayOf(data?.myAttendeeNameDisplay);

  const choose = async (display: AttendeeNameDisplayChoice) => {
    setFailed(false);
    try {
      await save({ variables: { display } });
    } catch {
      setFailed(true);
    }
  };

  return (
    <Card data-testid="attendee-name-card">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
          <IconDisc>
            <BadgeOutlinedIcon />
          </IconDisc>
          <Stack sx={{ flex: 1, minWidth: 0 }} spacing={1}>
            <Typography id="attendee-name-title" sx={{ fontSize: 15, fontWeight: 500 }}>
              {t('mweb.account.attendeeName.title')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('mweb.account.attendeeName.hint')}
            </Typography>
            <FormControl disabled={loading}>
              <RadioGroup aria-labelledby="attendee-name-title" value={current} onChange={(event) => choose(attendeeNameDisplayOf(event.target.value))}>
                {ATTENDEE_NAME_DISPLAYS.map((choice) => (
                  <FormControlLabel key={choice} value={choice} control={<Radio data-testid={`attendee-name-${choice}`} />} label={t(ATTENDEE_NAME_LABEL_KEY[choice])} />
                ))}
              </RadioGroup>
            </FormControl>
            {failed && <Alert severity="error">{t('mweb.account.attendeeName.saveFailed')}</Alert>}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
