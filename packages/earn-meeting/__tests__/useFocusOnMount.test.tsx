// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useFocusOnMount } from '../src/react/useFocusOnMount';

function Heading({ label }: Readonly<{ label: string }>) {
  const ref = useFocusOnMount<HTMLHeadingElement>();
  return (
    <h2 ref={ref} tabIndex={-1}>
      {label}
    </h2>
  );
}

function Page() {
  const [label, setLabel] = useState('First');
  return (
    <>
      <button onClick={() => setLabel('Renamed')}>rename</button>
      <Heading label={label} />
    </>
  );
}

describe('useFocusOnMount', () => {
  it('moves focus to its element when it first renders', () => {
    render(<Page />);
    expect(screen.getByRole('heading', { name: 'First' })).toHaveFocus();
  });

  it('does not take focus back on a later render', () => {
    render(<Page />);
    const button = screen.getByRole('button', { name: 'rename' });
    button.focus();
    fireEvent.click(button);
    expect(screen.getByRole('heading', { name: 'Renamed' })).not.toHaveFocus();
    expect(button).toHaveFocus();
  });

  it('does nothing when the ref is never attached', () => {
    function Unattached() {
      useFocusOnMount<HTMLDivElement>();
      return <p>no target</p>;
    }
    render(<Unattached />);
    expect(document.body).toHaveFocus();
  });
});
