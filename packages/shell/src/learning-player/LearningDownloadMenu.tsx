import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Divider, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Snackbar } from '@mui/material';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaptionOutlined';
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import VideoFileIcon from '@mui/icons-material/VideoFileOutlined';
import { DuncitButton } from '@duncit/buttons';
import { cuesToVtt, TUTORIAL_LANGUAGE_LABEL_KEYS } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { downloadFailureKey, LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { cuesToSrt, fileNameFor, saveLink, saveText, transcriptText } from './learningFiles';
import { languageCode, sizeText, type SourceOption } from './learningSource';
import { DOWNLOAD_LEARNING, type DownloadLearningData, type LearningCaptionsData } from './queries';
import { fireAndForget } from '@duncit/logs';

type Track = LearningCaptionsData['videoCaptions'][number];

export interface LearningDownloadMenuProps {
  tutorialId: string;
  title: string;
  /** The files the video can be saved as (the player's quality list): the original first. */
  options: readonly SourceOption[];
  /** The ready subtitle tracks: each can be saved as SRT or VTT, or as a transcript. */
  tracks?: LearningCaptionsData['videoCaptions'];
}

/**
 * Download: the video at the quality the viewer picks, its subtitles (SRT or
 * VTT) and its transcript. Saving the video asks the server first, which
 * checks the viewer may and counts the download.
 */
export default function LearningDownloadMenu({ tutorialId, title, options, tracks = [] }: Readonly<LearningDownloadMenuProps>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [download] = useMutation<DownloadLearningData>(DOWNLOAD_LEARNING);
  const close = () => setAnchor(null);
  const languageName = (language: string) => {
    const code = languageCode(language);
    return code ? t(TUTORIAL_LANGUAGE_LABEL_KEYS[code]) : language;
  };

  const saveVideo = async (option: SourceOption) => {
    close();
    try {
      const { data } = await download({ variables: { tutorial_id: tutorialId } });
      const stored = data?.downloadTutorial;
      if (!stored) throw new Error('downloadTutorial answered nothing');
      // The server's link is the stored original; a smaller copy is saved from its own address.
      saveLink(option.original ? stored.url : option.url, option.original ? stored.file_name : fileNameFor(`${title} ${option.label}`, 'mp4'));
    } catch (error) {
      LEARNING_LOGGER.error(LEARNING_LOG_PAGE, 'download', { message: messageOf(error) });
      setNote(t(downloadFailureKey(error)));
    }
  };

  const saveTrack = (kind: 'srt' | 'vtt' | 'txt', track: Track) => {
    close();
    const text = { srt: cuesToSrt, vtt: cuesToVtt, txt: (cues: typeof track.cues) => transcriptText(title, cues) }[kind](track.cues);
    saveText(text, fileNameFor(`${title} ${track.language}`, kind), kind === 'vtt' ? 'text/vtt' : 'text/plain');
  };

  return (
    <>
      <DuncitButton size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={(event) => setAnchor(event.currentTarget)} aria-haspopup="menu" aria-expanded={anchor !== null}>
        {t('learning.player.download.title')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={close} aria-label={t('learning.player.download.title')}>
        <ListSubheader>{t('learning.player.download.video')}</ListSubheader>
        {options.map((option) => (
          <MenuItem key={option.url} onClick={() => fireAndForget(saveVideo(option), LEARNING_LOGGER, 'LearningDownloadMenu', 'saveVideo')}>
            <ListItemIcon>
              <VideoFileIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText secondary={sizeText(option.size_bytes) || undefined}>{option.original ? t('learning.player.qualityOriginal') : option.label}</ListItemText>
          </MenuItem>
        ))}
        {tracks.length > 0 && <Divider />}
        {tracks.flatMap((track) => [
          <MenuItem key={`${track.language}-srt`} onClick={() => saveTrack('srt', track)}>
            <ListItemIcon>
              <ClosedCaptionIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('learning.player.download.srt', { vars: { language: languageName(track.language) } })}</ListItemText>
          </MenuItem>,
          <MenuItem key={`${track.language}-vtt`} onClick={() => saveTrack('vtt', track)}>
            <ListItemIcon>
              <ClosedCaptionIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('learning.player.download.vtt', { vars: { language: languageName(track.language) } })}</ListItemText>
          </MenuItem>,
          <MenuItem key={`${track.language}-txt`} onClick={() => saveTrack('txt', track)}>
            <ListItemIcon>
              <DescriptionIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('learning.player.download.transcript', { vars: { language: languageName(track.language) } })}</ListItemText>
          </MenuItem>,
        ])}
      </Menu>
      <Snackbar open={note !== null} autoHideDuration={3500} onClose={() => setNote(null)} message={note} />
    </>
  );
}
