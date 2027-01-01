import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { GigContact } from '@duncit/utils';
import ContactSharingNotice from '../ContactSharingNotice';
import GigContactActions from './GigContactActions';

/** A shared contact with one-tap call, WhatsApp and mail, and the free-for-now notice. */
export default function GigContactCard({ contact }: Readonly<{ contact: GigContact }>) {
  const { t } = useTranslation();

  return (
    <Card elevation={0} sx={{ borderRadius: 3 }} data-testid="gig-contact">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle2" component="h2">
            {t('gigJobs.contact.title')}
          </Typography>
          <Stack spacing={0.25}>
            <Typography variant="body1">{contact.name}</Typography>
            {contact.phone && <Typography variant="body2">{contact.phone}</Typography>}
            {contact.email && <Typography variant="body2">{contact.email}</Typography>}
          </Stack>
          <GigContactActions contact={contact} />
          <ContactSharingNotice />
        </Stack>
      </CardContent>
    </Card>
  );
}
