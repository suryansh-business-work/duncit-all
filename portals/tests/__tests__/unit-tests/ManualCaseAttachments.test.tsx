import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

/**
 * The upload field talks to the media store; here it is a stand-in that records
 * the settings the case gave it and lets a test add or remove a file, so what
 * is under test is the case's own wiring — folder, accepted types, limit, the
 * list it saves — and not ImageKit.
 */
interface FieldProps {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  folder?: string;
  accept?: string;
  max?: number;
  strategy?: string;
  label?: string;
  buttonLabel?: string;
}
const field = vi.hoisted(() => ({ last: null as FieldProps | null }));
vi.mock('@duncit/media-picker', async (io) => {
  const actual = await io<typeof import('@duncit/media-picker')>();
  return {
    ...actual,
    AttachmentUploadField: (props: FieldProps) => {
      field.last = props;
      return (
        <div role="group" aria-label={props.label}>
          <span data-testid="count">{props.value.length}</span>
          <button type="button" disabled={props.disabled} onClick={() => props.onChange([...props.value, NEW_FILE])}>
            {props.buttonLabel}
          </button>
          <button type="button" onClick={() => props.onChange(props.value.slice(1))}>
            drop first
          </button>
          <button type="button" onClick={() => props.onChange(Array.from({ length: 11 }, (_, i) => `${NEW_FILE}?n=${i}`))}>
            fill eleven
          </button>
        </div>
      );
    },
  };
});
vi.mock('../../src/pages/manual/shared/useCaseOptions', () => ({
  useCaseOptions: () => ({
    types: [{ value: 'TEST_CASE', label: 'Test case' }],
    priorities: [{ value: 'MEDIUM', label: 'Medium' }],
    environments: [{ value: 'STAGING', label: 'Staging' }],
    people: [],
    surfaces: [],
  }),
  useColumnOptions: () => [],
}));

import AttachmentGallery from '../../src/pages/manual/case-detail/attachments/AttachmentGallery';
import CaseAttachments from '../../src/pages/manual/case-detail/attachments';
import { NewCaseForm, NEW_CASE_FORM_ID, toCreateInput, BLANK_NEW_CASE } from '../../src/pages/manual/cases/new-case';
import { activityText } from '../../src/pages/manual/case-detail/activity/activityText';
import { CASE_ATTACHMENT_ACCEPT } from '../../src/pages/manual/shared/CaseAttachmentsField';
import type { ManualCase } from '../../src/pages/manual/shared/types';

const PHOTO = 'https://ik.imagekit.io/duncit/tests/manual/login-error.png';
const CLIP = 'https://ik.imagekit.io/duncit/tests/manual/checkout-bug.mp4';
const NOTES = 'https://ik.imagekit.io/duncit/tests/manual/notes';
const NEW_FILE = 'https://ik.imagekit.io/duncit/tests/manual/new-shot.png';

const record = (attachments: string[]): ManualCase =>
  ({ id: 'case-1', updated_at: '2026-12-21T10:00:00.000Z', attachments }) as unknown as ManualCase;

beforeEach(() => {
  resetOps();
  field.last = null;
});

describe('AttachmentGallery', () => {
  it('shows a picture as a thumbnail that opens full size in a new tab', () => {
    renderWithProviders(<AttachmentGallery urls={[PHOTO]} />);
    const link = screen.getByRole('link', { name: 'Open login-error.png' });
    expect(link).toHaveAttribute('href', PHOTO);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(link).getByRole('img', { name: 'login-error.png' })).toHaveAttribute('src', PHOTO);
  });

  it('plays a video in place with controls', () => {
    const { container } = renderWithProviders(<AttachmentGallery urls={[CLIP]} />);
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video).toHaveAttribute('src', CLIP);
    expect(video).toHaveAttribute('controls');
    expect(video).toHaveAttribute('aria-label', 'checkout-bug.mp4');
  });

  it('falls back to a plain link for a file that is neither', () => {
    const { container } = renderWithProviders(<AttachmentGallery urls={[NOTES]} />);
    expect(screen.getByRole('link', { name: 'Open notes' })).toHaveAttribute('href', NOTES);
    expect(container.querySelector('img, video')).toBeNull();
  });

  it('lists every file once, in the order given', () => {
    renderWithProviders(<AttachmentGallery urls={[PHOTO, CLIP, NOTES]} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('CaseAttachments', () => {
  it('says so when nothing is uploaded', () => {
    renderWithProviders(<CaseAttachments record={record([])} />);
    expect(screen.getByText(/No pictures or videos yet/)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the uploaded files', () => {
    renderWithProviders(<CaseAttachments record={record([PHOTO, CLIP])} />);
    expect(screen.getByRole('heading', { name: 'Pictures and videos' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('opens the uploader with the case settings and saves the whole list', async () => {
    renderWithProviders(<CaseAttachments record={record([PHOTO])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pictures and videos' }));

    expect(field.last).toMatchObject({
      value: [PHOTO],
      folder: '/tests/manual',
      accept: CASE_ATTACHMENT_ACCEPT,
      max: 10,
      strategy: 'direct',
    });
    expect(CASE_ATTACHMENT_ACCEPT).toBe('image/*,video/*');
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Add file' }));
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    fireEvent.click(save);

    await waitFor(() => expect(mutation('UpdateManualCase')).toHaveBeenCalledTimes(1));
    expect(mutation('UpdateManualCase').mock.calls[0][0].variables).toEqual({
      id: 'case-1',
      input: { attachments: [PHOTO, NEW_FILE] },
      expected_updated_at: '2026-12-21T10:00:00.000Z',
    });
    await waitFor(() => expect(screen.queryByTestId('count')).not.toBeInTheDocument());
  });

  it('saves an empty list when the last file is removed', async () => {
    renderWithProviders(<CaseAttachments record={record([PHOTO])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pictures and videos' }));
    fireEvent.click(screen.getByRole('button', { name: 'drop first' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mutation('UpdateManualCase')).toHaveBeenCalled());
    expect(mutation('UpdateManualCase').mock.calls[0][0].variables.input).toEqual({ attachments: [] });
  });

  it('discards the changes on Cancel without calling the server', () => {
    renderWithProviders(<CaseAttachments record={record([PHOTO])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pictures and videos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add file' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('count')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(mutation('UpdateManualCase')).not.toHaveBeenCalled();
  });

  it('keeps the uploader open and reports a save that failed', async () => {
    ops.mut.UpdateManualCase = vi.fn().mockRejectedValue(new Error('not allowed'));
    renderWithProviders(<CaseAttachments record={record([PHOTO])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pictures and videos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add file' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalled());
    expect(screen.getByTestId('count')).toHaveTextContent('2');
  });

  it('refuses more files than a case can hold, and does not call the server', async () => {
    renderWithProviders(<CaseAttachments record={record([])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pictures and videos' }));
    fireEvent.click(screen.getByRole('button', { name: 'fill eleven' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A case can have at most 10 pictures and videos.')).toBeInTheDocument();
    expect(mutation('UpdateManualCase')).not.toHaveBeenCalled();
  });
});

describe('New case with files', () => {
  const renderForm = (onSubmit = vi.fn()) => {
    const { container } = renderWithProviders(<NewCaseForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Checkout total is wrong' } });
    return { onSubmit, form: container.querySelector(`#${NEW_CASE_FORM_ID}`) as HTMLFormElement };
  };

  it('files the case with the uploaded files', async () => {
    const { onSubmit, form } = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Add file' }));
    fireEvent.submit(form);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const values = onSubmit.mock.calls[0][0];
    expect(values.attachments).toEqual([NEW_FILE]);
    expect(toCreateInput(values).attachments).toEqual([NEW_FILE]);
  });

  it('files a case with no files exactly as before', async () => {
    const { onSubmit, form } = renderForm();
    fireEvent.submit(form);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(toCreateInput(onSubmit.mock.calls[0][0])).not.toHaveProperty('attachments');
    expect(toCreateInput(BLANK_NEW_CASE)).not.toHaveProperty('attachments');
  });

  it('refuses more files than a case can hold', async () => {
    const { onSubmit, form } = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'fill eleven' }));
    fireEvent.submit(form);
    expect(await screen.findByText('A case can have at most 10 pictures and videos.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Activity for attachments', () => {
  const t = (key: string, options?: { vars?: Record<string, string> }) =>
    `${key}${options?.vars ? JSON.stringify(options.vars) : ''}`;
  const format = { formatDate: (value: string) => value };
  const entry = {
    id: 'a1',
    action: 'UPDATE',
    field: 'attachments',
    old_value: '',
    new_value: '',
    created_at: '2026-12-22T09:00:00Z',
    actor: { id: 'u1', name: 'Asha', photo: '' },
  };

  it('says the files changed, by the field name and without any from → to line', () => {
    const text = activityText(t as never, entry, 'Asha', format);
    expect(text.headline).toBe('testsManual.activity.changed{"name":"Asha","field":"testsManual.field.attachments"}');
    expect(text.detail).toBe('');
  });
});
