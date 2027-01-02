import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { pickRandomPods, RANDOM_PODS_LIMIT } from '@duncit/utils';

import HomeRandomPods from '../HomeRandomPods';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../../lib/open-pod', () => ({ openPod: h.open }));
vi.mock('../PodCard', () => ({
  default: (props: { pod: { id: string }; categoryLabel?: string | null; categoryIcon?: string | null; onOpen: () => void }) => (
    <button type="button" data-testid="card" data-icon={props.categoryIcon ?? ''} onClick={props.onOpen}>
      {props.pod.id} {props.categoryLabel}
    </button>
  ),
}));

const pods = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `p${i}` })) as never[];
const shown = () => screen.getAllByTestId('card').map((card) => card.textContent);

describe('Home’s random pods', () => {
  it('renders nothing for a city with no pods', () => {
    const { container } = render(<HomeRandomPods pods={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a capped mix under its title, and opens the pod tapped', () => {
    render(<HomeRandomPods pods={pods(14)} categoryLabelOf={() => 'Music'} categoryIconOf={() => 'icon.png'} />);
    expect(screen.getByText(fallbackT('mweb.home.randomPodsTitle'))).toBeInTheDocument();
    expect(screen.getAllByTestId('card')).toHaveLength(RANDOM_PODS_LIMIT);
    const first = screen.getAllByTestId('card')[0]!;
    expect(first).toHaveTextContent('Music');
    expect(first).toHaveAttribute('data-icon', 'icon.png');
    fireEvent.click(first);
    expect(h.open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: first.textContent!.split(' ')[0] }));
  });

  it('keeps its order while the visit lasts, whatever the feed refetches', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.42);
    const { rerender } = render(<HomeRandomPods pods={pods(6)} />);
    const order = shown();
    expect(order).toEqual(pickRandomPods(pods(6) as { id: string }[], 0.42).map((pod) => `${pod.id} `));
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    rerender(<HomeRandomPods pods={pods(6)} />);
    expect(shown()).toEqual(order);
    vi.restoreAllMocks();
  });
});
