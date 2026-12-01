import { Box, Stack } from '@mui/material';
import Editor from '@monaco-editor/react';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeft';
import { DuncitButton } from '@duncit/buttons';
import { formatMjml } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import MjmlAiButton from '../../../../components/MjmlAiButton';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Checks the body now, rather than on Next. */
  onVerify: () => void;
}

/** The MJML as code. */
export default function MjmlBody({ value, onChange, onVerify }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <DuncitButton size="small" variant="outlined" startIcon={<FormatAlignLeftIcon />} onClick={() => onChange(formatMjml(value))}>
          {t('marketing.campaigns.email.format')}
        </DuncitButton>
        <DuncitButton size="small" variant="outlined" startIcon={<FactCheckIcon />} onClick={onVerify}>
          {t('marketing.campaigns.email.verify')}
        </DuncitButton>
        <MjmlAiButton currentMjml={value} onApply={onChange} />
      </Stack>
      <Box sx={{ height: 420, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
        <Editor
          height="100%"
          defaultLanguage="html"
          value={value}
          onChange={(next) => onChange(next ?? '')}
          options={{ minimap: { enabled: false }, fontSize: 13, formatOnPaste: true, tabSize: 2, wordWrap: 'on', automaticLayout: true }}
        />
      </Box>
    </Stack>
  );
}
