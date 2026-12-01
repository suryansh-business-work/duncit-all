import { Box, Grid, Link, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import PermMediaOutlinedIcon from '@mui/icons-material/PermMediaOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialMessage } from '../../inbox-page/dm.queries';
import DetailsSection from './DetailsSection';
import { isPicture, sharedFiles, sharedPlaces, type SharedFile } from './shared-items';

/** Who shared a file and when, for the picture's name and the file's line. */
function useShared() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (file: SharedFile): string => {
    const name = file.name || t('marketing.inbox.dmAttachment', { vars: { type: file.type } });
    const vars = { name, at: file.at ? formatDateTime(file.at) : '' };
    return file.ours ? t('marketing.chats.fileOurs', { vars }) : t('marketing.chats.fileTheirs', { vars });
  };
}

function Picture({ file, label }: Readonly<{ file: SharedFile; label: string }>) {
  return (
    <Link href={file.url} target="_blank" rel="noopener noreferrer" sx={{ display: 'block' }} data-testid={`chat-file-${file.key}`}>
      <Box component="img" src={file.url} alt={label} loading="lazy" sx={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 1, display: 'block', bgcolor: 'action.hover' }} />
    </Link>
  );
}

/** Every picture, file and place sent in the chat, by either side, the latest first. */
export default function FilesSection({ messages }: Readonly<{ messages: readonly SocialMessage[] }>) {
  const { t } = useTranslation();
  const label = useShared();
  const files = sharedFiles(messages);
  const places = sharedPlaces(messages);
  const pictures = files.filter(isPicture);
  const others = files.filter((file) => !isPicture(file));
  const total = files.length + places.length;
  return (
    <DetailsSection
      name="files"
      title={t('marketing.chats.filesSection')}
      summary={total > 0 ? t('marketing.chats.filesSummary', { vars: { pictures: pictures.length, others: others.length + places.length } }) : t('marketing.chats.noFiles')}
      icon={<PermMediaOutlinedIcon fontSize="small" />}
    >
      {total === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.chats.filesHint')}
        </Typography>
      ) : (
        <Stack spacing={1.5}>
          {pictures.length > 0 && (
            <Grid container spacing={1}>
              {pictures.map((file) => (
                <Grid key={file.key} size={4}>
                  <Picture file={file} label={label(file)} />
                </Grid>
              ))}
            </Grid>
          )}
          {others.map((file) => (
            <Link key={file.key} href={file.url} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'flex', gap: 0.5, alignItems: 'center', overflowWrap: 'anywhere' }} data-testid={`chat-file-${file.key}`}>
              <AttachFileIcon fontSize="small" />
              {label(file)}
            </Link>
          ))}
          {places.map((place) => {
            const position = `${place.latitude},${place.longitude}`;
            return (
              <Link
                key={place.key}
                href={`https://www.google.com/maps/search/?api=1&query=${position}`}
                target="_blank"
                rel="noopener noreferrer"
                variant="body2"
                sx={{ display: 'flex', gap: 0.5, alignItems: 'center', overflowWrap: 'anywhere' }}
                data-testid={`chat-shared-place-${place.key}`}
              >
                <PlaceIcon fontSize="small" />
                {place.label || t('marketing.chats.placeAt', { vars: { position } })}
              </Link>
            );
          })}
        </Stack>
      )}
    </DetailsSection>
  );
}
