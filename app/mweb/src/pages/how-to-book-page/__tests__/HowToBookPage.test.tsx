import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import HowToBookLink from '../../../components/how-to-book/HowToBookLink';
import HowToBookPage from '..';

const mount = () => {
  render(
    <MemoryRouter initialEntries={['/faqs']}>
      <Routes>
        <Route path="/faqs" element={<HowToBookLink />} />
        <Route path="/how-to-book" element={<HowToBookPage />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'How to book a pod' }));
};

describe('How to book a pod', () => {
  it('opens from its row and goes back to it', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'How to book a pod' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByTestId('how-to-book-link')).toBeInTheDocument();
  });

  it('lists the four steps in order', () => {
    mount();
    const steps = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(steps.map((step) => within(step).getByRole('heading').textContent)).toEqual([
      'Pick a pod',
      'Book your spot',
      'Get your ticket',
      'Show up and enjoy',
    ]);
  });

  it('opens one common question at a time, and closes it again', () => {
    mount();
    const header = (key: string) => screen.getByTestId(`how-to-book-${key}-header`);
    expect(header('cancel')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(header('cancel'));
    expect(screen.getByTestId('how-to-book-cancel-content')).toHaveTextContent('only if someone fills your spot');
    fireEvent.click(header('friend'));
    expect(header('cancel')).toHaveAttribute('aria-expanded', 'false');
    expect(header('friend')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(header('friend'));
    expect(header('friend')).toHaveAttribute('aria-expanded', 'false');
  });
});
