import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CodeBlock } from '../src/CodeBlock';

describe('CodeBlock', () => {
  it('shows the text verbatim in a wrapping <pre>', () => {
    const curl = 'curl -F "file=@photo.jpg" "https://server.duncit.com/upload?ticket=abc"';
    render(<CodeBlock code={curl} />);

    const pre = screen.getByText(curl);
    expect(pre.tagName).toBe('PRE');
    expect(pre).toHaveStyle({ whiteSpace: 'pre-wrap', wordBreak: 'break-all' });
  });

  it('renders the action beside the block when one is given', () => {
    render(<CodeBlock code="{}" action={<button type="button">Copy the JSON</button>} />);

    expect(screen.getByRole('button', { name: 'Copy the JSON' })).toBeInTheDocument();
  });

  it('renders no action when none is given', () => {
    render(<CodeBlock code="https://mcp.duncit.com/mcp" />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
