import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LeaveRow, { type LeaveRowProps } from '../PodHistoryActions/LeaveRow';
import { fallbackT } from '../../../i18n/fallback';

const renderRow = (over: Partial<LeaveRowProps> = {}) => {
  const handlers = { onBackout: vi.fn(), onCancelSpot: vi.fn(), onRejoin: vi.fn(), onShowRefundStatus: vi.fn() };
  const view = render(
    <LeaveRow
      joined
      canBackout={false}
      backoutMaxed={false}
      backingOut={false}
      canCancelSpot={false}
      cancelSpotMaxed={false}
      cancellingSpot={false}
      canRejoin={false}
      rejoining={false}
      showRefundState={false}
      refundLabel="Pending"
      {...handlers}
      {...over}
    />
  );
  return { ...handlers, ...view };
};

describe('LeaveRow', () => {
  it('draws nothing when there is no way out, back or refund', () => {
    const { container } = renderRow();
    expect(container).toBeEmptyDOMElement();
  });

  it('offers a backout with what it means', () => {
    const { onBackout } = renderRow({ canBackout: true });
    expect(screen.getByText(fallbackT('mweb.podHistory.cantMakeItBody'))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ph-backout'));
    expect(onBackout).toHaveBeenCalledTimes(1);
  });

  it('holds the backout while it runs', () => {
    renderRow({ canBackout: true, backingOut: true });
    expect(screen.getByTestId('ph-backout')).toBeDisabled();
    expect(screen.getByTestId('ph-backout')).toHaveTextContent(fallbackT('mweb.podHistory.backingOut'));
  });

  it('disables both ways out for a booking that is no longer joined', () => {
    renderRow({ joined: false, canBackout: true, canCancelSpot: true });
    expect(screen.getByTestId('ph-backout')).toBeDisabled();
    expect(screen.getByTestId('ph-cancel-spot')).toBeDisabled();
  });

  it('offers a free spot cancel without the backout explanation', () => {
    const { onCancelSpot } = renderRow({ canCancelSpot: true });
    expect(screen.queryByText(fallbackT('mweb.podHistory.cantMakeItBody'))).not.toBeInTheDocument();
    expect(screen.queryByTestId('ph-backout')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ph-cancel-spot'));
    expect(onCancelSpot).toHaveBeenCalledTimes(1);
  });

  it('says the spot is being cancelled', () => {
    renderRow({ canCancelSpot: true, cancellingSpot: true });
    expect(screen.getByTestId('ph-cancel-spot')).toBeDisabled();
    expect(screen.getByTestId('ph-cancel-spot')).toHaveTextContent(fallbackT('mweb.podHistory.cancellingSpot'));
  });

  it('offers the way back in, and holds it while rejoining', () => {
    const { onRejoin } = renderRow({ canRejoin: true });
    fireEvent.click(screen.getByTestId('ph-rejoin'));
    expect(onRejoin).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(fallbackT('mweb.podHistory.cantMakeIt'))).not.toBeInTheDocument();
  });

  it('labels a rejoin in progress', () => {
    renderRow({ canRejoin: true, rejoining: true });
    expect(screen.getByTestId('ph-rejoin')).toBeDisabled();
    expect(screen.getByTestId('ph-rejoin')).toHaveTextContent(fallbackT('mweb.podHistory.rejoining'));
  });

  it('opens the refund status it names', () => {
    const { onShowRefundStatus } = renderRow({ showRefundState: true });
    expect(screen.getByTestId('ph-refund')).toHaveTextContent(
      fallbackT('mweb.podHistory.refundChip', { vars: { status: 'Pending' } })
    );
    fireEvent.click(screen.getByTestId('ph-refund'));
    expect(onShowRefundStatus).toHaveBeenCalledTimes(1);
  });
});
