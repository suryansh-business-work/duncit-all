import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import PodHashtagsAndSupport from '../PodHashtagsAndSupport';

const flags = vi.hoisted(() => ({}) as Record<string, boolean>);
vi.mock('../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, defaultValue = false) => flags[key] ?? defaultValue,
}));

type Pod = ComponentProps<typeof PodHashtagsAndSupport>['pod'];
const pod = { id: 'p1', pod_title: 'Sunset Yoga', pod_hashtag: ['yoga', 'calm'] } as unknown as Pod;

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

const renderIt = (value: Pod = pod) =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<PodHashtagsAndSupport pod={value} />} />
        <Route path="/support/tickets" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  delete flags.support_ticket_open;
});

describe('PodHashtagsAndSupport', () => {
  it('shows the hashtags and opens a booking ticket pre-filled with this pod', () => {
    renderIt();
    expect(screen.getByTestId('pod-details-hashtag-yoga')).toHaveTextContent('#yoga');
    fireEvent.click(screen.getByTestId('pod-details-contact-support'));
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/support/tickets?category=BOOKING&podId=p1&podTitle=Sunset%20Yoga&subject=Support%20-%20Sunset%20Yoga',
    );
  });

  it('drops the contact-support door while ticket creation is switched off, and shows no hashtag row when there are none', () => {
    flags.support_ticket_open = false;
    renderIt({ ...pod, pod_hashtag: [] } as Pod);
    expect(screen.queryByTestId('pod-details-contact-support')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pod-details-hashtag-yoga')).not.toBeInTheDocument();
  });
});
