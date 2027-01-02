import '@testing-library/jest-dom/vitest';
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PodShopSlider, { POD_SHOP_SLIDER } from '../PodShopSlider';

const mockNavigate = vi.fn();
vi.mock('react-router', async (io) => {
  const actual = await io<typeof import('react-router')>();
  return { ...actual, useNavigate: () => mockNavigate };
});
// react-slick measures the DOM; render its children directly for a deterministic
// test, with the arrows handed their click handlers as slick hands them.
const mockPrev = vi.fn();
const mockNext = vi.fn();
vi.mock('react-slick', () => ({
  default: (props: {
    children: ReactNode;
    arrows: boolean;
    prevArrow: ReactElement<{ onClick: () => void }>;
    nextArrow: ReactElement<{ onClick: () => void }>;
  }) => (
    <div>
      {props.children}
      {props.arrows ? (
        <>
          {cloneElement(props.prevArrow, { onClick: mockPrev })}
          {cloneElement(props.nextArrow, { onClick: mockNext })}
        </>
      ) : null}
    </div>
  ),
}));
// VideoMedia mounts a <video> element — keep it lightweight in the test.
vi.mock('../../../components/media/VideoMedia', () => ({
  default: ({ src }: { src: string }) => <div data-testid="slider-video">{src}</div>,
}));

const mockLogError = vi.fn();
vi.mock('@duncit/logs', () => ({ logs: { mWeb: { error: (...args: unknown[]) => mockLogError(...args) } } }));

const slide = (over: Record<string, unknown>) => ({
  heading: '',
  subheading: '',
  cta_label: '',
  cta_url: '',
  ...over,
});

const sliderMock = (media: unknown[]) => ({
  request: { query: POD_SHOP_SLIDER },
  result: { data: { branding: { pod_shop_slider: media } } },
});

const renderSlider = (media: unknown[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[sliderMock(media), sliderMock(media)]}>
      <MemoryRouter>
        <PodShopSlider />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('PodShopSlider', () => {
  it('renders nothing until slider media is configured', async () => {
    const { container } = renderSlider([]);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="pod-shop-slider"]')).not.toBeInTheDocument(),
    );
  });

  it('stays hidden when the slider query fails, and logs the failure', async () => {
    const { container } = render(
      <MockedProvider
        mockLinkDefaultOptions={{ delay: 0 }}
        mocks={[{ request: { query: POD_SHOP_SLIDER }, error: new Error('offline') }]}
      >
        <MemoryRouter>
          <PodShopSlider />
        </MemoryRouter>
      </MockedProvider>,
    );
    await waitFor(() =>
      expect(mockLogError).toHaveBeenCalledWith('PodShopSlider', 'load', expect.objectContaining({ error: expect.anything() })),
    );
    expect(container.querySelector('[data-testid="pod-shop-slider"]')).not.toBeInTheDocument();
  });

  it('renders ordered image + video slides', async () => {
    renderSlider([
      slide({ url: 'https://cdn/b.mp4', type: 'VIDEO', order: 1 }),
      slide({ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 }),
    ]);
    expect(await screen.findByTestId('pod-shop-slider')).toBeInTheDocument();
    expect(screen.getByAltText('Pod Shop')).toHaveAttribute('src', 'https://cdn/a.jpg');
    expect(screen.getByTestId('slider-video')).toHaveTextContent('https://cdn/b.mp4');
  });

  it('renders the overlay heading + CTA and navigates on click', async () => {
    renderSlider([
      slide({
        url: 'https://cdn/a.jpg',
        type: 'IMAGE',
        order: 0,
        heading: 'Gear Up',
        subheading: 'Top picks',
        cta_label: 'Shop Now',
        cta_url: '/shop',
      }),
    ]);
    expect(await screen.findByText('Gear Up')).toBeInTheDocument();
    expect(screen.getByText('Top picks')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Shop Now' }));
    expect(mockNavigate).toHaveBeenCalledWith('/shop');
  });

  it('steps back and forward from the arrows', async () => {
    renderSlider([
      slide({ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 }),
      slide({ url: 'https://cdn/b.jpg', type: 'IMAGE', order: 1 }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Scroll left' }));
    expect(mockPrev).toHaveBeenCalledTimes(1);
    expect(mockNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  it('offers no arrows for a single slide', async () => {
    renderSlider([slide({ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 })]);
    await screen.findByTestId('pod-shop-slider');
    expect(screen.queryByTestId('pod-shop-slider-prev')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pod-shop-slider-next')).not.toBeInTheDocument();
  });

  it('lets the shopper stop the slideshow and start it again', async () => {
    renderSlider([
      slide({ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 }),
      slide({ url: 'https://cdn/b.jpg', type: 'IMAGE', order: 1 }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Pause slideshow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play slideshow' }));
    expect(screen.getByRole('button', { name: 'Pause slideshow' })).toBeInTheDocument();
  });
});
