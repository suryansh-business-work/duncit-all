/**
 * The external survey builder as staff use it: the palette (click and drag),
 * the canvas (drop, reorder, duplicate, remove), type-specific fields, the
 * Zod rules shown on their fields, the preview, and what Save hands back.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

vi.mock('../../../components/image-drop-field/ImageDropField', () => ({
  default: ({ label, value, onChange, error, testId }: { label: string; value: string | null; onChange: (url: string | null) => void; error?: string; testId?: string }) => (
    <div data-testid={testId}>
      <button type="button" onClick={() => onChange(`https://ik.imagekit.io/${testId}.png`)}>{`upload ${label}`}</button>
      {value && <span>{value}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  ),
}));

import ExternalSurveyForm, { type SavedSurvey } from './external-survey.form';
import { DRAG_MOVE, DRAG_NEW } from './dnd';
import { SURVEY_LIMITS, emptySurveyForm, newQuestion, type ExternalSurveyFormValues } from './external-survey.types';

const onSave = vi.fn<(values: ExternalSurveyFormValues, publish: boolean) => Promise<void>>();

const wrap = (node: ReactNode) => (
  <MemoryRouter>
    <LocalizationProvider dateAdapter={AdapterDateFns}>{node}</LocalizationProvider>
  </MemoryRouter>
);

const renderForm = (initialValues: ExternalSurveyFormValues = emptySurveyForm(), saved: SavedSurvey | null = null, error: string | null = null) =>
  render(wrap(<ExternalSurveyForm initialValues={initialValues} saved={saved} saving={false} error={error} onSave={onSave} />));

const fill = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

/** A drag carrying the builder's own data, as the browser hands it to a drop target. */
const transfer = (data: Record<string, string>) => ({
  types: Object.keys(data),
  getData: (type: string) => data[type] ?? '',
  setData: vi.fn(),
  effectAllowed: 'all',
});

const titles = () => screen.queryAllByTestId(/^question-title-\d+$/).map((input) => (input as HTMLInputElement).value);

beforeEach(() => {
  onSave.mockReset();
  onSave.mockResolvedValue(undefined);
});

describe('ExternalSurveyForm', () => {
  it('starts a new survey empty, with draft and publish buttons and no link yet', () => {
    renderForm();
    expect(screen.getByRole('heading', { level: 1, name: 'New external survey' })).toBeInTheDocument();
    expect(screen.getByTestId('survey-save')).toHaveTextContent('Save draft');
    expect(screen.getByTestId('survey-publish')).toBeInTheDocument();
    expect(screen.queryByTestId('survey-link')).not.toBeInTheDocument();
    expect(screen.getByText('Drag an element here to add your first question')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^palette-/)).toHaveLength(14);
  });

  it('shows the Zod messages on their fields and does not save', async () => {
    renderForm();
    fireEvent.click(screen.getByTestId('palette-SHORT_TEXT'));
    fireEvent.click(screen.getByTestId('survey-save'));

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Every question needs a title')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves a draft and saves-and-publishes with the typed values', async () => {
    renderForm();
    fill('survey-title', 'Venue feedback');
    fireEvent.click(screen.getByTestId('palette-SHORT_TEXT'));
    fill('question-title-0', 'Your name');
    fireEvent.click(screen.getByTestId('survey-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [values, publish] = onSave.mock.calls[0];
    expect(publish).toBe(false);
    expect(values.title).toBe('Venue feedback');
    expect(values.questions).toHaveLength(1);
    expect(values.questions[0]).toMatchObject({ type: 'SHORT_TEXT', title: 'Your name', required: true });

    fireEvent.click(screen.getByTestId('survey-publish'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls[1][1]).toBe(true);
  });

  it('adds what is dropped from the palette where it is dropped', () => {
    renderForm();
    fireEvent.drop(screen.getByTestId('canvas-drop-end'), { dataTransfer: transfer({ [DRAG_NEW]: 'DROPDOWN' }) });
    expect(screen.getByTestId('question-card-0')).toHaveTextContent('Dropdown');
    expect(screen.getByTestId('options-0').querySelectorAll('input')).toHaveLength(2);

    fireEvent.drop(screen.getByTestId('question-card-0'), { dataTransfer: transfer({ [DRAG_NEW]: 'RATING' }) });
    expect(screen.getByTestId('question-card-0')).toHaveTextContent('Rating');
    expect(screen.getByTestId('question-card-1')).toHaveTextContent('Dropdown');
  });

  it('lights a card up while something is dragged over it, but not for a file', () => {
    renderForm({ ...emptySurveyForm(), questions: [newQuestion('YES_NO')] });
    const card = screen.getByTestId('question-card-0');
    fireEvent.dragOver(card, { dataTransfer: transfer({}) });
    fireEvent.dragOver(card, { dataTransfer: transfer({ [DRAG_NEW]: 'NPS' }) });
    fireEvent.dragLeave(card);
    fireEvent.dragOver(screen.getByTestId('canvas-drop-end'), { dataTransfer: transfer({ [DRAG_NEW]: 'NPS' }) });
    fireEvent.dragOver(screen.getByTestId('canvas-drop-end'), { dataTransfer: transfer({}) });
    fireEvent.dragLeave(screen.getByTestId('canvas-drop-end'));
    fireEvent.drop(card, { dataTransfer: transfer({ Files: '' }) });
    expect(titles()).toHaveLength(1);
  });

  it('reorders by dragging a card handle and by the move buttons', () => {
    const questions = ['A', 'B', 'C'].map((title) => ({ ...newQuestion('SHORT_TEXT'), title }));
    renderForm({ ...emptySurveyForm(), questions });

    const handle = screen.getByTestId('question-handle-0');
    const setData = vi.fn();
    fireEvent.dragStart(handle, { dataTransfer: { setData, effectAllowed: 'all' } });
    expect(setData).toHaveBeenCalledWith(DRAG_MOVE, '0');

    fireEvent.drop(screen.getByTestId('question-card-2'), { dataTransfer: transfer({ [DRAG_MOVE]: '0' }) });
    expect(titles()).toEqual(['B', 'C', 'A']);

    fireEvent.drop(screen.getByTestId('canvas-drop-end'), { dataTransfer: transfer({ [DRAG_MOVE]: '0' }) });
    expect(titles()).toEqual(['C', 'A', 'B']);

    fireEvent.drop(screen.getByTestId('question-card-1'), { dataTransfer: transfer({ [DRAG_MOVE]: '1' }) });
    expect(titles()).toEqual(['C', 'A', 'B']);

    expect(screen.getByTestId('question-up-0')).toBeDisabled();
    expect(screen.getByTestId('question-down-2')).toBeDisabled();
    fireEvent.click(screen.getByTestId('question-down-0'));
    expect(titles()).toEqual(['A', 'C', 'B']);
    fireEvent.click(screen.getByTestId('question-up-2'));
    expect(titles()).toEqual(['A', 'B', 'C']);
  });

  it('duplicates a question right under it and removes one', () => {
    renderForm({ ...emptySurveyForm(), questions: [{ ...newQuestion('SHORT_TEXT'), qid: 'q1', title: 'Name' }] });
    fireEvent.click(screen.getByTestId('question-duplicate-0'));
    expect(titles()).toEqual(['Name', 'Name']);
    fireEvent.click(screen.getByTestId('question-remove-0'));
    expect(titles()).toEqual(['Name']);
  });

  it('turns a question into a choice with two options, and a section loses its Required switch', async () => {
    renderForm({ ...emptySurveyForm(), questions: [newQuestion('SHORT_TEXT')] });
    expect(screen.getByTestId('placeholder-0')).toBeInTheDocument();

    const pick = async (label: string) => {
      fireEvent.mouseDown(within(screen.getByTestId('question-card-0')).getByRole('combobox', { name: 'Type' }));
      fireEvent.click(await screen.findByRole('option', { name: label }));
    };

    await pick('Single choice');
    expect(screen.getByTestId('options-0').querySelectorAll('input')).toHaveLength(2);
    expect(screen.queryByTestId('placeholder-0')).not.toBeInTheDocument();

    await pick('Multiple choice');
    expect(screen.getByTestId('options-0').querySelectorAll('input')).toHaveLength(2);

    await pick('Section');
    expect(within(screen.getByTestId('question-card-0')).queryByLabelText('Required')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Section heading/)).toBeInTheDocument();
  });

  it('edits options: add, reorder and remove, with the list rule under them', async () => {
    renderForm({ ...emptySurveyForm(), title: 'S', questions: [{ ...newQuestion('SINGLE_CHOICE'), title: 'Pick' }] });
    fill('option-0-0', 'Red');
    fill('option-0-1', 'Blue');
    fireEvent.click(screen.getByTestId('option-add-0'));
    fill('option-0-2', 'Green');

    fireEvent.click(screen.getByRole('button', { name: 'Move option 3 up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move option 1 down' }));
    const labels = () => [0, 1, 2].map((i) => (screen.getByTestId(`option-0-${i}`) as HTMLInputElement).value);
    expect(labels()).toEqual(['Green', 'Red', 'Blue']);

    fireEvent.click(screen.getByTestId('option-remove-0-0'));
    fireEvent.click(screen.getByTestId('option-remove-0-0'));
    fireEvent.click(screen.getByTestId('survey-save'));
    expect(await screen.findByText('Add at least two options')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('asks each picture-choice option for a picture and takes an upload', async () => {
    renderForm({
      ...emptySurveyForm(),
      title: 'S',
      questions: [{ ...newQuestion('IMAGE_CHOICE'), title: 'Look', options: [{ oid: null, label: 'A', image_url: null }, { oid: null, label: 'B', image_url: null }] }],
    });
    fireEvent.click(screen.getByTestId('survey-save'));
    expect(await screen.findAllByText('Add a picture')).toHaveLength(2);

    fireEvent.click(within(screen.getByTestId('option-image-0-0')).getByRole('button'));
    fireEvent.click(within(screen.getByTestId('option-image-0-1')).getByRole('button'));
    fireEvent.click(screen.getByTestId('survey-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].questions[0].options.map((o) => o.image_url)).toEqual([
      'https://ik.imagekit.io/option-image-0-0.png',
      'https://ik.imagekit.io/option-image-0-1.png',
    ]);
  });

  it('shows the rating scale and the number bounds for those types', () => {
    renderForm({ ...emptySurveyForm(), questions: [newQuestion('RATING'), newQuestion('NUMBER')] });
    expect(screen.getByLabelText('Stars')).toBeInTheDocument();
    expect(screen.getByTestId('min-1')).toBeInTheDocument();
    expect(screen.getByTestId('max-1')).toBeInTheDocument();
  });

  it('takes a cover image and changes the mode hint with the mode', async () => {
    renderForm({ ...emptySurveyForm(), title: 'S' });
    expect(screen.getByText('Anyone with the link can answer without giving an email.')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'How people take it' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Email verified' }));
    expect(screen.getByText(/confirm it with a code/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'upload Cover image' }));
    fireEvent.click(screen.getByTestId('survey-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ mode: 'AUTH', cover_image_url: 'https://ik.imagekit.io/survey-cover.png' });
  });

  it('a saved published survey shows its link and status and saves without a publish button', () => {
    renderForm({ ...emptySurveyForm(), title: 'Live' }, { status: 'PUBLISHED', url: 'https://duncit.com/survey/for-everyone/AbCdEf1234' }, 'Server said no');
    expect(screen.getByRole('heading', { level: 1, name: 'Edit external survey' })).toBeInTheDocument();
    expect(screen.getByTestId('survey-link')).toHaveValue('https://duncit.com/survey/for-everyone/AbCdEf1234');
    expect(screen.getByText('This survey is published: anyone with the link can answer it.')).toBeInTheDocument();
    expect(screen.getByTestId('survey-save')).toHaveTextContent('Save changes');
    expect(screen.queryByTestId('survey-publish')).not.toBeInTheDocument();
    expect(screen.getByTestId('external-survey-error')).toHaveTextContent('Server said no');
  });

  it('previews the survey as typed, every question type and the thank-you screen', async () => {
    const all = (['SECTION', 'SHORT_TEXT', 'LONG_TEXT', 'SINGLE_CHOICE', 'MULTI_CHOICE', 'DROPDOWN', 'IMAGE_CHOICE', 'YES_NO', 'RATING', 'NPS', 'EMAIL'] as const).map((type) => ({
      ...newQuestion(type),
      title: `T-${type}`,
      description: type === 'SHORT_TEXT' ? 'Help text' : '',
      image_url: type === 'LONG_TEXT' ? 'https://ik.imagekit.io/q.png' : null,
      options: newQuestion(type).options.map((o, i) => ({ ...o, label: i === 0 ? 'First' : '', image_url: type === 'IMAGE_CHOICE' && i === 0 ? 'https://ik.imagekit.io/o.png' : null })),
    }));
    renderForm({
      ...emptySurveyForm(),
      title: 'Preview me',
      description: 'Intro',
      mode: 'AUTH',
      cover_image_url: 'https://ik.imagekit.io/c.png',
      thank_you_title: 'Cheers',
      thank_you_message: 'See you',
      cta_label: 'Visit',
      cta_url: 'https://duncit.com',
      questions: all,
    });
    fireEvent.click(screen.getByTestId('survey-preview-open'));
    const preview = within(await screen.findByTestId('survey-preview'));
    expect(preview.getByText('Preview me')).toBeInTheDocument();
    expect(preview.getByText('Intro')).toBeInTheDocument();
    expect(preview.getByText('T-SECTION')).toBeInTheDocument();
    expect(preview.getByText(/^1\. T-SHORT_TEXT/)).toBeInTheDocument();
    expect(preview.getByText('Help text')).toBeInTheDocument();
    // Single, multiple and picture choice draw their options; a closed dropdown keeps them in its menu.
    expect(preview.getAllByText('First')).toHaveLength(3);
    expect(preview.getAllByText('Option 2')).toHaveLength(3);
    expect(preview.getByRole('button', { name: 'Yes' })).toBeInTheDocument();
    expect(preview.getByRole('button', { name: '10' })).toBeInTheDocument();
    expect(preview.getByPlaceholderText('name@example.com')).toBeInTheDocument();
    expect(preview.getByTestId('preview-auth-step')).toBeInTheDocument();
    expect(preview.getByText('Cheers')).toBeInTheDocument();
    expect(preview.getByRole('link', { name: 'Visit' })).toHaveAttribute('href', 'https://duncit.com');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('survey-preview')).not.toBeInTheDocument());
    // Every question type at once is a heavy render, slower under coverage on a busy runner.
  }, 15_000);

  it('previews an empty survey with its defaults', async () => {
    renderForm();
    fireEvent.click(screen.getByTestId('survey-preview-open'));
    const preview = within(await screen.findByTestId('survey-preview'));
    expect(preview.getByText('Untitled')).toBeInTheDocument();
    expect(preview.getByText('No questions yet.')).toBeInTheDocument();
    expect(preview.getByText('Thank you!')).toBeInTheDocument();
    expect(preview.queryByTestId('preview-auth-step')).not.toBeInTheDocument();
  });

  it('marks a palette element as a new question when its drag starts', () => {
    renderForm();
    const dataTransfer = transfer({});
    fireEvent.dragStart(screen.getByTestId('palette-NPS'), { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(DRAG_NEW, 'NPS');
  });

  it('stops adding past the limit, and refuses to save a survey loaded with more', async () => {
    // One over the limit, as a survey saved before the cap could arrive.
    const over = Array.from({ length: SURVEY_LIMITS.questions + 1 }, (_, i) => ({ ...newQuestion('SHORT_TEXT'), title: `Q${i}` }));
    renderForm({ ...emptySurveyForm(), title: 'Big', questions: over });
    expect(screen.getByText(`A survey can have at most ${SURVEY_LIMITS.questions} questions.`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('palette-EMAIL'));
    expect(titles()).toHaveLength(SURVEY_LIMITS.questions + 1);

    fireEvent.click(screen.getByTestId('survey-save'));
    expect(await screen.findByText(`A survey can have at most ${SURVEY_LIMITS.questions} questions`, {}, { timeout: 60_000 })).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    // A hundred cards is a heavy render: about 10 s alone, past 30 s on a busy CI runner under coverage.
  }, 90_000);

  it('never stars a section in the preview, even one saved as required', async () => {
    renderForm({ ...emptySurveyForm(), title: 'Walk-in', questions: [{ ...newQuestion('SECTION'), title: 'Part 2', required: true }, { ...newQuestion('SHORT_TEXT'), title: '' }] });
    fireEvent.click(screen.getByTestId('survey-preview-open'));
    const preview = within(await screen.findByTestId('survey-preview'));
    expect(preview.getAllByLabelText('Required')).toHaveLength(1);
    expect(preview.getByText('Part 2')).not.toHaveTextContent('*');
    // A question not yet given a title still shows, as Untitled.
    expect(preview.getByText(/^1\. Untitled/)).toBeInTheDocument();
  });
});
