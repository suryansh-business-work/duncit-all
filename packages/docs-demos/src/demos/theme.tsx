import { Alert, Chip, Paper, Stack, TextField, ThemeProvider } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { CHAT_THEMES, chatBubbleColors, contrastRatio, createDuncitTheme, mix, textOn, tokens, type ChatTheme } from '@duncit/theme';
import { defineDemo, defineDemos } from '../types';

/** Exactly the four accent values a portal hands the factory. */
interface ThemeMock {
  mode: 'light' | 'dark';
  accent_light: string;
  accent_main: string;
  accent_hover: string;
  accent_active: string;
}

/** One's own message in a console's chat, in a theme the person picked. */
interface ChatThemeMock {
  mode: 'light' | 'dark';
  theme: ChatTheme;
  text: string;
}

export default defineDemos('theme', [
  defineDemo<ChatThemeMock>({
    id: 'chat-themes',
    title: 'Chat themes',
    note: "Change theme to 'BLUE', 'GREEN', 'PURPLE', 'AMBER', 'GREY' or 'BRAND', and mode to 'dark'. The fill and the ink come from the console's own palette, so each one stays easy to read in both modes.",
    mock: { mode: 'dark', theme: 'SOFT', text: 'Two spots left for Sunday. Shall I hold one?' },
    render: (mock) => (
      <ThemeProvider theme={createDuncitTheme(mock.mode)}>
        <Paper sx={{ p: 2.5, borderRadius: 2 }}>
          <Stack spacing={1} sx={{ alignItems: 'flex-end' }}>
            <Paper sx={(theme) => ({ px: 1.5, py: 1, borderRadius: 2, maxWidth: '80%', ...chatBubbleColors(theme, mock.theme) })}>{mock.text}</Paper>
          </Stack>
        </Paper>
      </ThemeProvider>
    ),
    compute: (mock) => ({
      'Every theme': CHAT_THEMES,
      'This bubble': chatBubbleColors(createDuncitTheme(mock.mode), mock.theme),
    }),
  }),
  defineDemo<ThemeMock>({
    id: 'accent',
    title: 'One theme factory, every portal',
    note:
      "Change accent_main to '#0ea5e9' or flip mode to 'dark'. The controls below are plain MUI — everything about how they look comes from the theme this package builds.",
    mock: {
      mode: 'light',
      accent_light: '#a78bfa',
      accent_main: '#7c3aed',
      accent_hover: '#6d28d9',
      accent_active: '#5b21b6',
    },
    render: (mock) => (
      <ThemeProvider
        theme={createDuncitTheme(mock.mode, {
          light: mock.accent_light,
          main: mock.accent_main,
          hover: mock.accent_hover,
          active: mock.accent_active,
        })}
      >
        <Paper sx={{ p: 2.5, borderRadius: 2 }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} useFlexGap sx={{
              flexWrap: "wrap"
            }}>
              <DuncitButton variant="contained">Create pod</DuncitButton>
              <DuncitButton variant="outlined">Cancel</DuncitButton>
              <DuncitButton variant="text">Learn more</DuncitButton>
              <Chip label="HOST" color="primary" />
              <Chip label="PENDING" color="warning" variant="outlined" />
            </Stack>
            <TextField label="Pod title" defaultValue="Sunday Badminton Doubles" size="small" />
            <Alert severity="info">Gift cards are charged at face value — no fees on top.</Alert>
          </Stack>
        </Paper>
      </ThemeProvider>
    ),
    compute: (mock) => ({
      'White on accent_main': `${contrastRatio(mock.accent_main, tokens.common.white).toFixed(2)}:1`,
      'Text that reads on accent_main': textOn(mock.accent_main, tokens.neutral[900]),
      'accent_main one step darker': mix(mock.accent_main, tokens.common.black, 0.1),
      'Default accent': tokens.defaultAccent,
      'Radii': tokens.radius,
      'Semantic colours': tokens.semantic,
      'Dark surfaces': tokens.dark,
    }),
  }),
]);
