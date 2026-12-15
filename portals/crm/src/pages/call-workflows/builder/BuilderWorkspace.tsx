import { Box, Paper, useTheme } from '@mui/material';
import type { WorkflowGraph } from './useWorkflowGraph';
import NodePalette from './NodePalette';
import WorkflowCanvas from './WorkflowCanvas';
import SidePanel from './SidePanel';

/** The palette, the canvas and the side panel side by side on a desktop, stacked on a narrow screen. */
export default function BuilderWorkspace({ graph }: Readonly<{ graph: WorkflowGraph }>) {
  const theme = useTheme();
  const height = theme.spacing(75);
  return (
    <Paper
      variant="outlined"
      sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: `${theme.spacing(28)} 1fr ${theme.spacing(44)}` }, overflow: 'hidden' }}
    >
      <Box sx={{ borderRight: { md: 1 }, borderColor: 'divider', overflowY: 'auto', maxHeight: { md: height } }}>
        <NodePalette onAdd={(type) => graph.addNode(type)} />
      </Box>
      <Box sx={{ height, minWidth: 0 }}>
        <WorkflowCanvas graph={graph} />
      </Box>
      <Box sx={{ borderLeft: { md: 1 }, borderColor: 'divider', p: 2, overflowY: 'auto', maxHeight: { md: height } }}>
        <SidePanel graph={graph} />
      </Box>
    </Paper>
  );
}
