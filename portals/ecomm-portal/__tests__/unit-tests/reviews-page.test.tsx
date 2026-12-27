import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';

import { makeFeedbackSchema, toFeedbackValues } from '../../src/pages/reviews/feedback-form';
import ReviewsPage from '../../src/pages/reviews/ReviewsPage';
import { renderConsole } from './harness';

const review = (over = {}) => ({ id: 'r1', product_id: 'p1', product_name: 'Dog harness', user_name: 'Neha', rating: 5, comment: 'Fits well', images: [], seller_reply: '', status: 'PENDING', verified_buyer: true, created_at: '2026-12-20T10:00:00.000Z', __typename: 'StoreReviewRow', ...over });
const feedback = (over = {}) => ({ id: 'f1', name: 'Neha', rating: 5, comment: 'Quick delivery', source: 'STORE', status: 'PENDING', by_shopper: true, created_at: '2026-12-20T10:00:00.000Z', __typename: 'StoreFeedback', ...over });

const open = (path: string, { reviews = [], items = [] }: { reviews?: unknown[]; items?: unknown[] } = {}) =>
  renderConsole(
    <Routes>
      <Route path="/reviews/:tab" element={<ReviewsPage />} />
    </Routes>,
    {
      StoreReviewsTable: { storeReviewsTable: { total: reviews.length, rows: reviews, __typename: 'StoreReviewTablePage' } },
      StoreAdminFeedback: { storeAdminFeedback: items },
      StoreSetReviewStatus: { storeSetReviewStatus: true },
      StoreReplyReview: { storeReplyReview: true },
      StoreDeleteReview: { storeDeleteReview: true },
      StoreSetFeedbackStatus: { storeSetFeedbackStatus: true },
      StoreDeleteFeedback: { storeDeleteFeedback: true },
      StoreSaveFeedback: { storeSaveFeedback: { id: 'f2', __typename: 'StoreFeedback' } },
    },
    path,
  );

describe('product reviews', () => {
  it('wait with a way to approve or reject each, and say who bought it here', async () => {
    const { asked } = open('/reviews/products', { reviews: [review(), review({ id: 'r2', status: 'APPROVED', verified_buyer: false, comment: '' })] });
    const [first, second] = await screen.findAllByRole('row');
    expect(within(first).getByText('ecommPortal.reviews.pending')).toBeTruthy();
    expect(within(first).getByText('shell.common.yes')).toBeTruthy();
    expect(within(second).getByText('shell.common.no')).toBeTruthy();
    expect(within(second).queryByRole('button', { name: 'ecommPortal.reviews.approveNamed' })).toBeNull();
    expect(within(second).getByText('ecommPortal.reviews.hide')).toBeTruthy();
    fireEvent.click(within(first).getByRole('button', { name: 'ecommPortal.reviews.approveNamed' }));
    await waitFor(() => expect(asked('StoreSetReviewStatus')).toEqual([{ id: 'r1', status: 'APPROVED' }]));
    await waitFor(() => expect(asked('StoreReviewsTable').length).toBeGreaterThan(1));
  });

  it('can be answered and removed', async () => {
    const { asked } = open('/reviews/products', { reviews: [review()] });
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.reviews.replyTo' }));
    fireEvent.change(screen.getByRole('textbox', { name: /ecommPortal\.reviews\.reply/ }), { target: { value: 'Thank you' } });
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.reviews.sendReply' }));
    await waitFor(() => expect(asked('StoreReplyReview')).toEqual([{ id: 'r1', reply: 'Thank you' }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'shell.a11y.deleteNamed' }));
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.delete' }));
    await waitFor(() => expect(asked('StoreDeleteReview')).toEqual([{ id: 'r1' }]));
  });
});

describe('store reviews', () => {
  it('open from the tab, and an unknown address goes to the products', async () => {
    open('/reviews/nowhere');
    fireEvent.click(await screen.findByRole('tab', { name: 'ecommPortal.reviews.tabStore' }));
    expect(await screen.findByText('ecommPortal.reviews.storeEmpty')).toBeTruthy();
    expect(screen.getByText('ecommPortal.reviews.realOnly')).toBeTruthy();
  });

  it('are decided here; a shopper’s words cannot be edited, one added here can', async () => {
    const { asked } = open('/reviews/store', { items: [feedback(), feedback({ id: 'f2', name: 'Asha', source: 'WHATSAPP', status: 'REJECTED', by_shopper: false })] });
    const [theirs, added] = await screen.findAllByRole('listitem');
    expect(within(theirs).queryByRole('button', { name: 'shell.a11y.editNamed' })).toBeNull();
    expect(within(added).getByText('ecommPortal.reviews.sourceWhatsapp')).toBeTruthy();
    expect(within(added).queryByRole('button', { name: 'ecommPortal.reviews.rejectNamed' })).toBeNull();
    fireEvent.click(within(theirs).getByRole('button', { name: 'ecommPortal.reviews.rejectNamed' }));
    await waitFor(() => expect(asked('StoreSetFeedbackStatus')).toEqual([{ id: 'f1', status: 'REJECTED' }]));

    fireEvent.click(within(added).getByRole('button', { name: 'shell.a11y.editNamed' }));
    fireEvent.change(screen.getByLabelText(/ecommPortal\.reviews\.theirWords/), { target: { value: 'Quick!' } });
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(asked('StoreSaveFeedback')).toEqual([{ id: 'f2', input: { name: 'Asha', rating: 5, comment: 'Quick!', source: 'WHATSAPP' } }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('can be added with stars, words and where they were said', async () => {
    const { asked } = open('/reviews/store');
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.reviews.add' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    expect(await screen.findByText('ecommPortal.reviews.ratingRequired')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/ecommPortal\.reviews\.customerName/), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText(/ecommPortal\.reviews\.theirWords/), { target: { value: 'Lovely' } });
    // Stars can be taken back before saving.
    fireEvent.click(screen.getByRole('radio', { name: '4 Stars' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Empty' }));
    fireEvent.click(screen.getByRole('radio', { name: '4 Stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(asked('StoreSaveFeedback')).toEqual([{ id: null, input: { name: 'Asha', rating: 4, comment: 'Lovely', source: 'WHATSAPP' } }]));
  });

  it('are left alone when the form is cancelled', async () => {
    const { asked } = open('/reviews/store');
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.reviews.add' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(asked('StoreSaveFeedback')).toEqual([]);
  });

  it('are deleted only once confirmed', async () => {
    const { asked } = open('/reviews/store', { items: [feedback()] });
    const remove = async () => fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.deleteNamed' }));
    await remove();
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await remove();
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.delete' }));
    await waitFor(() => expect(asked('StoreDeleteFeedback')).toEqual([{ id: 'f1' }]));
  });

  it('never offers an operator to write as a shopper', () => {
    const schema = makeFeedbackSchema((key) => key);
    const words = { ...toFeedbackValues(null), name: 'A', rating: 5, comment: 'B' };
    expect(schema.safeParse(words).success).toBe(true);
    expect(schema.safeParse({ ...words, source: 'STORE' }).success).toBe(false);
  });
});
