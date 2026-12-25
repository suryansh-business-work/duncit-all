import { useMemo, useState } from 'react';
import { useForm, type Path, type PathValue, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { useLearningPlaylists } from '../useLearningPlaylists';
import CaptionsField from './CaptionsField';
import ChaptersField from './ChaptersField';
import DetailsFields from './DetailsFields';
import FilingFields from './FilingFields';
import ThumbnailField from './ThumbnailField';
import VideoFileField from './VideoFileField';
import CurrentVideoFile from './CurrentVideoFile';
import PairField from './PairField';
import { useCaptionsFile, type CaptionsDraft } from './useCaptionsFile';
import { useThumbnail } from './useThumbnail';
import { useVideoFile, type UploadedVideo } from './useVideoFile';
import type { LearningVideoRow } from '../types';
import { learningVideoMessages, makeVideoFormSchema, type VideoFormOutput, type VideoFormValues } from './video.types';

export const VIDEO_FORM_ID = 'learning-video-form';

export interface VideoFormProps {
  initialValues: VideoFormValues;
  errorMessage: string | null;
  /** The stored recording being edited; none when adding. */
  current?: LearningVideoRow;
  onSubmit: (values: VideoFormOutput, captions: CaptionsDraft | null) => void;
}

/** The files (video, thumbnail, captions) on one side; the words, the filing and the chapters on the other. */
export default function VideoForm({ initialValues, errorMessage, current, onSubmit }: Readonly<VideoFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVideoFormSchema(learningVideoMessages(t)), [t]);
  const { control, handleSubmit, setValue, watch, formState } = useForm<VideoFormValues, unknown, VideoFormOutput>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as Resolver<VideoFormValues, unknown, VideoFormOutput>,
    mode: 'onTouched',
  });
  const [videoUrl, thumbnailUrl, durationSec, sizeBytes, title, portal, language] = watch(['video_url', 'thumbnail_url', 'duration_sec', 'size_bytes', 'title', 'portal', 'language']);
  const media = useVideoFile();
  const thumbnail = useThumbnail();
  const captions = useCaptionsFile();
  const { playlists } = useLearningPlaylists(portal);
  const [picked, setPicked] = useState<UploadedVideo | null>(null);

  const setField = <K extends Path<VideoFormValues>>(name: K, value: PathValue<VideoFormValues, K>) => setValue(name, value, { shouldDirty: true, shouldValidate: true });

  const onVideo = async (file: File) => {
    const uploaded = await media.pick(file);
    if (!uploaded) return;
    setField('video_url', uploaded.url);
    setField('duration_sec', uploaded.durationSec);
    setField('size_bytes', uploaded.sizeBytes);
    setPicked(uploaded);
  };
  const onImage = async (file: File) => {
    const url = await thumbnail.upload(file);
    if (url !== null) setField('thumbnail_url', url);
  };
  const onFrame = async () => {
    if (!picked) return;
    const url = await thumbnail.fromVideo(picked.file, picked.durationSec);
    if (url !== null) setField('thumbnail_url', url);
  };

  return (
    <form id={VIDEO_FORM_ID} onSubmit={handleSubmit((values) => onSubmit(values, captions.draft))} noValidate data-testid="learning-video-form">
      <Stack spacing={2} sx={{ mt: 1 }}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={3}>
              <Typography variant="overline" component="h3">
                {t('learning.uploads.sectionMedia')}
              </Typography>
              {current && <CurrentVideoFile video={current} />}
              <VideoFileField
                url={videoUrl}
                durationSec={durationSec}
                sizeBytes={sizeBytes}
                hint={media.hint}
                stage={media.stage}
                pct={media.pct}
                error={media.error}
                fieldError={formState.errors.video_url?.message}
                onFile={onVideo}
              />
              <ThumbnailField
                url={thumbnailUrl}
                title={title}
                uploading={thumbnail.uploading}
                error={thumbnail.error}
                fieldError={formState.errors.thumbnail_url?.message}
                canPickFrame={picked !== null}
                onImage={onImage}
                onPickFrame={onFrame}
                onRemove={() => setField('thumbnail_url', '')}
              />
              <CaptionsField
                draft={captions.draft}
                error={captions.error}
                languageName={t(language === 'hi' ? 'learning.uploads.languageHindi' : 'learning.uploads.languageEnglish')}
                onFile={captions.load}
                onClear={captions.clear}
              />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={3}>
              <DetailsFields control={control} />
              <PairField control={control} portal={portal} language={language} videoId={current?.id} />
              <FilingFields control={control} playlists={playlists} />
              <ChaptersField control={control} />
            </Stack>
          </Grid>
        </Grid>
      </Stack>
    </form>
  );
}
