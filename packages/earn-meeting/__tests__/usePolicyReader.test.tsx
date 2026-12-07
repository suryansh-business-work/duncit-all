// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePolicyReader } from '../src/react/usePolicyReader';

type Reader = ReturnType<typeof usePolicyReader>;
let reader: Reader;

/** A drawer's text box with one section per id; `withBox: false` renders the sections with no box. */
function Harness({ resetKey, ids, withBox = true }: Readonly<{ resetKey: string; ids: string[]; withBox?: boolean }>) {
  reader = usePolicyReader(resetKey);
  const sections = ids.map((id) => (
    <section key={id} ref={reader.sectionRef(id)} data-top={id === 'b' ? 500 : 0}>
      {id}
    </section>
  ));
  return withBox ? (
    <div data-testid="box" ref={reader.boxRef} onScroll={reader.onScroll}>
      {sections}
    </div>
  ) : (
    sections
  );
}

const scrollTo = vi.fn();
beforeEach(() => {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return Number(this.dataset.top ?? 0);
  });
  HTMLElement.prototype.scrollTo = scrollTo;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  scrollTo.mockReset();
});

function scrollBox(top: number) {
  const box = screen.getByTestId('box');
  box.scrollTop = top;
  fireEvent.scroll(box);
}

describe('usePolicyReader', () => {
  it('marks the first section once laid out, and keeps Accept locked while text is left', async () => {
    render(<Harness resetKey="all" ids={['a', 'b']} />);
    await waitFor(() => expect(reader.activeId).toBe('a'));
    expect(reader.readToEnd).toBe(false);
  });

  it('follows the section in view, unlocks at the end and stays unlocked when scrolled back up', () => {
    render(<Harness resetKey="all" ids={['a', 'b']} />);
    scrollBox(460);
    expect(reader.activeId).toBe('b');
    expect(reader.readToEnd).toBe(false);
    scrollBox(600);
    expect(reader.readToEnd).toBe(true);
    scrollBox(0);
    expect(reader.readToEnd).toBe(true);
    expect(reader.activeId).toBe('a');
  });

  it('starts a new read from the top, locked again, when the drawer shows something else', () => {
    const { rerender } = render(<Harness resetKey="one:a" ids={['a']} />);
    scrollBox(600);
    expect(reader.readToEnd).toBe(true);

    rerender(<Harness resetKey="one:b" ids={['b']} />);
    expect(reader.readToEnd).toBe(false);
    expect(screen.getByTestId('box').scrollTop).toBe(0);
  });

  it('counts text shorter than the box as read as soon as it lays out', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    render(<Harness resetKey="one:a" ids={['a']} />);
    await waitFor(() => expect(reader.readToEnd).toBe(true));
  });

  it('jumps a section to the top smoothly, or at once for reduced motion, and ignores unknown ids', () => {
    const { rerender } = render(<Harness resetKey="all" ids={['a', 'b']} />);
    act(() => reader.scrollToSection('b'));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'smooth' });

    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    act(() => reader.scrollToSection('b'));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'auto' });

    act(() => reader.scrollToSection('gone'));
    expect(scrollTo).toHaveBeenCalledTimes(2);

    // A removed section is forgotten, so a jump to it does nothing either.
    rerender(<Harness resetKey="all" ids={['a']} />);
    act(() => reader.scrollToSection('b'));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('does nothing before the box exists', () => {
    render(<Harness resetKey="all" ids={['a']} withBox={false} />);
    act(() => reader.onScroll());
    act(() => reader.scrollToSection('a'));
    expect(reader.activeId).toBeNull();
    expect(reader.readToEnd).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
