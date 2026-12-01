import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import type { UseFormGetValues, UseFormSetValue } from 'react-hook-form';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../queries';
import { CHECK_SOCIAL_DRAFT_QUALITY, type PostQuality, type QualityDraftInput } from '../planner/queries';
import QualityResult from '../planner/quality/QualityResult';
import { useCalendarSettings } from '../planner/useCalendarSettings';
import { captionList, keepMeasured, type SocialPostFormValues } from './social-post.types';

interface Props {
  getValues: UseFormGetValues<SocialPostFormValues>;
  setValue: UseFormSetValue<SocialPostFormValues>;
  platforms: SocialPlatform[];
}

const draftOf = (values: SocialPostFormValues, platforms: SocialPlatform[]): QualityDraftInput => ({
  platforms,
  text: values.text,
  captions: captionList(values.captions),
  media: values.media.map(keepMeasured),
  post_type: values.post_type,
  first_comment: values.first_comment.trim(),
});

/** Checks the post as it stands in the composer, saved or not, and offers the suggested text. The result goes once that text is used: it was for the old words. */
export default function ComposerQuality({ getValues, setValue, platforms }: Readonly<Props>) {
  const { t } = useTranslation();
  const { minScore } = useCalendarSettings();
  const [quality, setQuality] = useState<PostQuality | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checkMut, { loading }] = useMutation<{ checkSocialDraftQuality: PostQuality }>(CHECK_SOCIAL_DRAFT_QUALITY);

  const check = async () => {
    setProblem(null);
    try {
      const { data } = await checkMut({ variables: { input: draftOf(getValues(), platforms) } });
      setQuality(data?.checkSocialDraftQuality ?? null);
    } catch (error) {
      setProblem(parseApiError(error));
    }
  };

  const takeText = (text: string) => {
    setValue('text', text, { shouldDirty: true, shouldValidate: true });
    setQuality(null);
    notify(t('marketing.planner.textUsed'), 'success');
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} data-testid="composer-quality">
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} loading={loading} onClick={check} data-testid="composer-quality-check">
            {quality ? t('marketing.planner.checkAgain') : t('marketing.planner.checkQuality')}
          </DuncitButton>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.planner.draftHint')}
          </Typography>
        </Stack>
        {problem && <Alert severity="error">{problem}</Alert>}
        {quality && <QualityResult quality={quality} minScore={minScore} onUseText={takeText} />}
      </Stack>
    </Paper>
  );
}
