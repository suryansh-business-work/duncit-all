import { useState } from 'react';
import { Stack } from '@mui/material';
import { TutorialAppsField, TutorialTitleCell, blankTutorialValues, toTutorialInput, tutorialSchema, type TutorialFormValues } from '@duncit/tutorial-form';
import { defineDemo, defineDemos } from '../types';

interface RowMock {
  title: string;
  description: string;
  thumbnail_url: string;
}

interface AppsMock {
  apps: string[];
}

const APP_OPTIONS = [
  { value: 'duncit', label: 'Duncit' },
  { value: 'venue', label: 'Duncit Venue' },
  { value: 'host', label: 'Duncit Host' },
];

function AppsFieldDemo({ initial }: Readonly<{ initial: string[] }>) {
  const [apps, setApps] = useState(initial);
  return <TutorialAppsField value={apps} options={APP_OPTIONS} onChange={setApps} />;
}

const english = (key: string) => key;

export default defineDemos('tutorial-form', [
  defineDemo<RowMock>({
    id: 'title-cell',
    title: 'A Learning in a table row',
    note: 'Clear thumbnail_url to see the video icon a Learning without a cover shows.',
    mock: { title: 'Add your first space', description: 'Rooms, tables and slots in two minutes', thumbnail_url: 'https://ik.imagekit.io/duncit/learnings/space.jpg' },
    render: (mock) => <TutorialTitleCell row={mock} />,
  }),
  defineDemo<AppsMock>({
    id: 'apps-field',
    title: 'The duncit.com/apps pages a Learning is listed on',
    note: 'An id the console has no name for yet shows as the id itself.',
    mock: { apps: ['venue', 'duncit'] },
    render: (mock) => (
      <Stack sx={{ maxWidth: 420 }}>
        <AppsFieldDemo key={mock.apps.join(',')} initial={mock.apps} />
      </Stack>
    ),
  }),
  defineDemo<TutorialFormValues>({
    id: 'schema',
    title: 'What a save sends',
    note: 'The shared schema checks the values and toTutorialInput builds the createTutorial input. Empty the title to see the refusal.',
    mock: {
      ...blankTutorialValues('joining', ['venue', 'venue', 'duncit']),
      title: 'Add your first space',
      video_url: 'https://ik.imagekit.io/duncit/learnings/space.mp4',
      audio_versions: [{ language: 'hi', video_url: 'https://ik.imagekit.io/duncit/learnings/space-hi.mp4', duration_sec: 95 }],
      duration_sec: 95,
    },
    compute: (mock) => {
      const result = tutorialSchema(english).safeParse(mock);
      return result.success ? { input: toTutorialInput(result.data) } : { refused: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) };
    },
  }),
]);
