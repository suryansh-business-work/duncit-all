import { Avatar, Chip, Link, Stack, Typography } from '@mui/material';
import EmailIcon from '@mui/icons-material/Email';
import PhoneIcon from '@mui/icons-material/Phone';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { radii } from '@duncit/auth-tokens';
import type { PodAttendanceClubAdmin, PodAttendanceLabels } from '@duncit/utils';

/** One contact chip, only rendered when there is something to open. */
function ContactChip({
  href,
  icon,
  label,
  testId,
}: Readonly<{ href: string; icon: React.ReactElement; label: string; testId: string }>) {
  return (
    <Chip
      size="small"
      icon={icon}
      label={label}
      component={Link}
      href={href}
      clickable
      data-testid={testId}
      sx={{ fontWeight: 700 }}
    />
  );
}

function ClubAdminRow({
  admin,
  labels,
}: Readonly<{ admin: PodAttendanceClubAdmin; labels: PodAttendanceLabels }>) {
  // `tel:`/`wa.me` want the number without spaces or separators. `replace(/g)`
  // rather than `replaceAll` — this package's tsconfig target predates ES2021.
  const dial = admin.phone.replace(/[^\d+]/g, '');
  const wa = admin.whatsapp.replace(/\D/g, '');
  return (
    <Stack
      direction="row"
      spacing={1.5}
      data-testid={`attendance-club-admin-row-${admin.id}`}
      sx={{
        alignItems: "center"
      }}>
      <Avatar src={admin.avatar_url || undefined} alt="" sx={{ width: 34, height: 34 }}>
        {(admin.name[0] ?? '?').toUpperCase()}
      </Avatar>
      <Stack sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
          {admin.name}
        </Typography>
        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5, pt: 0.5 }}>
          {admin.email && (
            <ContactChip
              href={`mailto:${admin.email}`}
              icon={<EmailIcon />}
              label={labels.contactEmail}
              testId={`attendance-club-admin-email-${admin.id}`}
            />
          )}
          {dial && (
            <ContactChip
              href={`tel:${dial}`}
              icon={<PhoneIcon />}
              label={labels.contactPhone}
              testId={`attendance-club-admin-phone-${admin.id}`}
            />
          )}
          {wa && (
            <ContactChip
              href={`https://wa.me/${wa}`}
              icon={<WhatsAppIcon />}
              label={labels.contactWhatsapp}
              testId={`attendance-club-admin-whatsapp-${admin.id}`}
            />
          )}
        </Stack>
      </Stack>
    </Stack>
  );
}

/**
 * Who to ask when the host cannot mark somebody themselves.
 *
 * Sits at the BOTTOM of the page, under the roster: it is the answer to "this
 * person is missing and I cannot add them", which is a question the host only
 * has after reading the list.
 */
export default function ClubAdminHelpCard({
  admins,
  labels,
  calm,
}: Readonly<{
  admins: readonly PodAttendanceClubAdmin[];
  labels: PodAttendanceLabels;
  calm?: boolean;
}>) {
  return (
    <Stack
      spacing={1.5}
      data-testid="attendance-club-admin-card"
      sx={
        calm
          ? { p: 2, borderRadius: `${radii.xl}px`, bgcolor: 'background.paper' }
          : { p: 1.5, borderRadius: '16px', border: 1, borderColor: 'divider' }
      }
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
        {labels.clubAdminTitle}
      </Typography>
      <Typography variant="caption" sx={{
        color: "text.secondary"
      }}>
        {labels.clubAdminBody}
      </Typography>
      {admins.length === 0 ? (
        <Typography variant="body2" data-testid="attendance-club-admin-none" sx={{
          color: "text.secondary"
        }}>
          {labels.clubAdminNone}
        </Typography>
      ) : (
        admins.map((admin) => <ClubAdminRow key={admin.id} admin={admin} labels={labels} />)
      )}
    </Stack>
  );
}
