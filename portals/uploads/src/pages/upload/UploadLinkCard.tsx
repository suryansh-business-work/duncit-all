import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import CodeBlock from '../../components/CodeBlock';
import { errorMessage } from '../../lib/format';
import {
  CREATE_UPLOAD_LINK,
  keepVariables,
  PORTALS_SURFACE,
  type CreateUploadLinkData,
  type CreateUploadLinkVars,
  type KeepOptions,
} from './queries';

interface UploadLinkCardProps {
  folder: string;
  keep: KeepOptions;
}

/**
 * A signed, one-time link to upload one file into the chosen folder without
 * signing in — for an MCP client, curl or a script. It lasts ten minutes; the
 * card shows the link, when it expires, the size cap and a ready curl command.
 */
export default function UploadLinkCard({ folder, keep }: Readonly<UploadLinkCardProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [failure, setFailure] = useState<string | null>(null);
  const [createLink, { data, loading }] = useMutation<CreateUploadLinkData, CreateUploadLinkVars>(CREATE_UPLOAD_LINK);
  const link = data?.createUploadLink;

  const create = async () => {
    setFailure(null);
    try {
      await createLink({ variables: { folder, file_name: null, surface: PORTALS_SURFACE, mime_type: null, ...keepVariables(keep) } });
    } catch (error: unknown) {
      setFailure(errorMessage(error, t('uploads.upload.linkFailed')));
    }
  };

  return (
    <SectionCard title={t('uploads.upload.linkTitle')}>
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('uploads.upload.linkHint')}
        </Typography>
        <DuncitButton variant="outlined" startIcon={<LinkIcon />} disabled={loading} onClick={create} sx={{ alignSelf: 'flex-start' }} data-testid="uploads-create-link">
          {loading ? t('uploads.upload.linkCreating') : t('uploads.upload.linkCreate')}
        </DuncitButton>
        {failure ? <Alert severity="error">{failure}</Alert> : null}
        {link ? (
          <Stack spacing={1} data-testid="uploads-link-result">
            <CodeBlock code={link.upload_url} copyLabel={t('uploads.upload.copyLink')} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('uploads.upload.linkExpires', { vars: { when: formatDateTime(link.expires_at), size: formatBytes(link.max_bytes) } })}
            </Typography>
            <CodeBlock code={link.curl_example} copyLabel={t('uploads.upload.copyCurl')} />
          </Stack>
        ) : null}
      </Stack>
    </SectionCard>
  );
}
