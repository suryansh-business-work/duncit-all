import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DetailsDrawer } from '../src/DetailsDrawer';

describe('DetailsDrawer', () => {
  it('is a dialog named by its heading, with the subtitle and content inside', () => {
    render(
      <DetailsDrawer open title="cover.png" subtitle="/pods/42" closeLabel="Close file details" onClose={vi.fn()}>
        <p>File body</p>
      </DetailsDrawer>,
    );

    const drawer = screen.getByRole('dialog', { name: 'cover.png' });
    expect(drawer).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'cover.png' })).toBeInTheDocument();
    expect(screen.getByText('/pods/42')).toBeInTheDocument();
    expect(screen.getByText('File body')).toBeInTheDocument();
  });

  it('leaves the subtitle out when none is given', () => {
    render(
      <DetailsDrawer open title="Tool call" closeLabel="Close" onClose={vi.fn()}>
        <span>body</span>
      </DetailsDrawer>,
    );

    expect(screen.getByRole('dialog', { name: 'Tool call' }).querySelectorAll('.MuiTypography-body2')).toHaveLength(0);
  });

  it('closes from its named close button and from Escape', async () => {
    const onClose = vi.fn();
    render(
      <DetailsDrawer open title="Row" closeLabel="Close file details" onClose={onClose}>
        <span>body</span>
      </DetailsDrawer>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Close file details' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('is as wide as a row’s details need, or wide enough for a table', () => {
    const css = () => Array.from(document.querySelectorAll('style'), (style) => style.textContent).join('');
    const { rerender } = render(
      <DetailsDrawer open title="Row" closeLabel="Close" onClose={vi.fn()}>
        <span>body</span>
      </DetailsDrawer>,
    );
    expect(css()).toContain('width:560px');
    expect(css()).not.toContain('width:960px');

    rerender(
      <DetailsDrawer open size="lg" title="Row" closeLabel="Close" onClose={vi.fn()}>
        <span>body</span>
      </DetailsDrawer>,
    );
    expect(css()).toContain('width:960px');
  });

  it('renders nothing while closed', () => {
    render(
      <DetailsDrawer open={false} title="Hidden" closeLabel="Close" onClose={vi.fn()}>
        <span>body</span>
      </DetailsDrawer>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
