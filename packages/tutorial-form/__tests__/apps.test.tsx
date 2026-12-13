import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TUTORIAL_STUDIO_APPS, useTutorialAppOptions } from '../src/apps';
import { saveErrorMessage } from '../src/errors';
import TutorialTitleCell from '../src/TutorialTitleCell';
import { toAppList } from '../src/tutorial-form/TutorialAppsField';
import { renderWithProviders, studioAppsMock } from './testkit';

function Probe({ ids }: Readonly<{ ids: string[] }>) {
  const { options, labelOf } = useTutorialAppOptions();
  return (
    <>
      <p data-testid="options">{options.map((option) => `${option.value}=${option.label}`).join('|')}</p>
      <p data-testid="labels">{ids.map(labelOf).join('|')}</p>
    </>
  );
}

describe('useTutorialAppOptions', () => {
  it('lists the member app first, then the studio apps by their store names', async () => {
    renderWithProviders(<Probe ids={['venue', 'duncit', 'retired']} />, [studioAppsMock()]);
    expect(await screen.findByText('duncit=Duncit|venue=Duncit Venue|host=Duncit Host')).toBeInTheDocument();
    expect(screen.getByTestId('labels')).toHaveTextContent('Duncit Venue|Duncit|retired');
  });

  it('names a studio app by its id when the names cannot be read', async () => {
    renderWithProviders(<Probe ids={['venue']} />, [{ request: { query: TUTORIAL_STUDIO_APPS }, error: new Error('down') }]);
    expect(screen.getByTestId('options')).toHaveTextContent('duncit=Duncit');
    expect(await screen.findByText('venue')).toBeInTheDocument();
  });
});

describe('toAppList', () => {
  it('keeps the select array, and splits a comma-joined autofill', () => {
    expect(toAppList(['venue', 'host'])).toEqual(['venue', 'host']);
    expect(toAppList('venue,host')).toEqual(['venue', 'host']);
    expect(toAppList('')).toEqual([]);
  });
});

describe('saveErrorMessage', () => {
  const refusal = (code: string, errors?: unknown) => ({ graphQLErrors: [{ message: 'Validation failed', extensions: { code, errors } }] });

  it('lets a refused write explain itself, field messages first', () => {
    expect(saveErrorMessage(refusal('BAD_USER_INPUT', ['Title is too long', 3]), 'Could not save.')).toBe('Title is too long');
    expect(saveErrorMessage(refusal('CONFLICT'), 'Could not save.')).toBe('Validation failed');
  });

  it('keeps anything else to the console’s own sentence', () => {
    expect(saveErrorMessage(refusal('INTERNAL_SERVER_ERROR'), 'Could not save.')).toBe('Could not save.');
    expect(saveErrorMessage(new Error('socket hang up'), 'Could not save.')).toBe('Could not save.');
    expect(saveErrorMessage({ errors: [{ message: 'Bad' }] }, 'Could not save.')).toBe('Could not save.');
    expect(saveErrorMessage({ errors: [{ message: '', extensions: { code: 'BAD_USER_INPUT' } }] }, 'Could not save.')).toBe('Could not save.');
  });
});

describe('TutorialTitleCell', () => {
  it('shows the cover, the title and the description of a Learning', () => {
    render(<TutorialTitleCell row={{ title: 'Add your first space', description: 'Rooms and slots', thumbnail_url: 'https://ik.imagekit.io/cover.jpg' }} />);
    expect(screen.getByText('Add your first space')).toBeInTheDocument();
    expect(screen.getByText('Rooms and slots')).toBeInTheDocument();
    expect(document.querySelector('img')).toHaveAttribute('src', 'https://ik.imagekit.io/cover.jpg');
    expect(screen.queryByTestId('OndemandVideoIcon')).toBeNull();
  });

  it('shows a video icon for a Learning without a cover', () => {
    render(<TutorialTitleCell row={{ title: 'Get paid', description: '', thumbnail_url: '' }} />);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByTestId('OndemandVideoIcon')).toBeInTheDocument();
  });
});
