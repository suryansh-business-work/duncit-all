import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

interface Props {
  tool: { name: string; title: string; summary: string; built_in: boolean };
}

/** A tool's title over its name, with what it does on hover. */
export default function ToolName({ tool }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack>
      <Typography variant="body2" noWrap title={tool.summary}>
        {tool.title}
      </Typography>
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
        {tool.built_in ? `${tool.name} · ${t('ai.askDuncit.tools.builtIn')}` : tool.name}
      </Typography>
    </Stack>
  );
}
