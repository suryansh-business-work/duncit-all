import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OrderItemIssueForm from './order-item-issue.form';
import { fallbackT } from '../../i18n/fallback';

const h = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('../../utils/imagekit', () => ({ useImagekitUpload: () => ({ upload: h.upload, uploading: false }) }));
vi.mock('../../utils/uploadLimits', () => ({ useAttachmentGate: () => () => null }));

const renderForm = (over: Partial<Parameters<typeof OrderItemIssueForm>[0]> = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(
    <OrderItemIssueForm itemLine="Bowl · Order #PO-1" busy={false} errorMessage={null} onCancel={onCancel} onSubmit={onSubmit} {...over} />
  );
  return { onSubmit, onCancel };
};

const pickFile = (name: string, type: string) =>
  fireEvent.change(screen.getByTestId('ticket-attach-input'), { target: { files: [new File(['x'], name, { type })] } });

const submit = () => fireEvent.click(screen.getByTestId('item-issue-submit'));

beforeEach(() => {
  vi.clearAllMocks();
  h.upload.mockResolvedValue('https://img/1.jpg');
});

describe('OrderItemIssueForm', () => {
  it('names the item, warns to keep it and says this is not a return', () => {
    renderForm();
    const form = screen.getByTestId('item-issue-form');
    expect(form).toHaveTextContent('Bowl · Order #PO-1');
    expect(form).toHaveTextContent(fallbackT('mweb.itemIssue.keepWarning'));
    expect(form).toHaveTextContent(fallbackT('mweb.itemIssue.notReturn'));
    expect(form).toHaveTextContent(fallbackT('mweb.itemIssue.photosHint'));
  });

  it('refuses an empty report and says what is missing', async () => {
    const { onSubmit } = renderForm();
    submit();
    expect(await screen.findByTestId('item-issue-photos-error')).toHaveTextContent(fallbackT('mweb.itemIssue.errorPhotoRequired'));
    expect(screen.getByText(fallbackT('mweb.itemIssue.errorPickType'))).toBeInTheDocument();
    expect(screen.getByText(fallbackT('mweb.itemIssue.errorDescriptionShort', { vars: { min: 10 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes images only', async () => {
    renderForm();
    pickFile('bill.pdf', 'application/pdf');
    expect(await screen.findByTestId('ticket-attach-error')).toHaveTextContent(fallbackT('mweb.itemIssue.imageOnly'));
    expect(h.upload).not.toHaveBeenCalled();
  });

  it('submits the type, the description and the uploaded photo', async () => {
    const { onSubmit } = renderForm();
    fireEvent.mouseDown(within(screen.getByTestId('issue_type')).getByRole('combobox'));
    fireEvent.click(await screen.findByTestId('item-issue-type-DAMAGED'));
    fireEvent.change(screen.getByTestId('field-description'), { target: { value: 'Cracked when it arrived' } });
    pickFile('crack.jpg', 'image/jpeg');
    await waitFor(() => expect(screen.getByText(fallbackT('mweb.itemIssue.photosCaption', { vars: { count: 1, max: 5 } }))).toBeInTheDocument());
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ issue_type: 'DAMAGED', description: 'Cracked when it arrived', photos: ['https://img/1.jpg'] });
    expect(h.upload).toHaveBeenCalledWith(expect.any(File), '/support/tickets');
  });

  it('shows the server refusal and blocks both buttons while sending', () => {
    const { onCancel } = renderForm({ busy: true, errorMessage: 'Already reported' });
    expect(screen.getByTestId('item-issue-error')).toHaveTextContent('Already reported');
    expect(screen.getByTestId('item-issue-submit')).toBeDisabled();
    expect(screen.getByTestId('item-issue-submit')).toHaveTextContent(fallbackT('mweb.itemIssue.submitting'));
    fireEvent.click(screen.getByTestId('item-issue-cancel'));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancels when idle', () => {
    const { onCancel } = renderForm();
    fireEvent.click(screen.getByTestId('item-issue-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
