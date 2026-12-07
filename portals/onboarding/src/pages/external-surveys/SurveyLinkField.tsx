import { InputAdornment, Stack, TextField, Tooltip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitIconButton } from '@duncit/buttons';
import { CopyButton } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  url: string;
  /** Under the box: whether the link already takes answers. */
  hint?: string;
}

/** The survey's public duncit.com link, read-only, with Copy and Open beside it. */
export default function SurveyLinkField({ url, hint }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('externalSurveys.share.link')}
      value={url}
      fullWidth
      size="small"
      helperText={hint}
      slotProps={{
        htmlInput: { readOnly: true, 'data-testid': 'survey-link' },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <Stack direction="row" spacing={0.5}>
                <CopyButton
                  text={url}
                  label={t('externalSurveys.share.copy')}
                  doneMessage={t('externalSurveys.share.copied')}
                  failedMessage={t('externalSurveys.share.copyFailed')}
                />
                <Tooltip title={t('externalSurveys.share.open')}>
                  <DuncitIconButton
                    size="small"
                    component="a"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('externalSurveys.share.open')}
                  >
                    <OpenInNewIcon fontSize="small" />
                  </DuncitIconButton>
                </Tooltip>
              </Stack>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
