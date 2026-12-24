import { useState, type ReactNode } from 'react';

/** What the shared Learning player package would draw, reduced to its props so the watch page's wiring can be read off the DOM. */

interface WatchProps {
  currentId: string;
  language: string;
  startAt?: number;
  listSlug?: string;
  sidebar?: ReactNode | null;
  below?: ReactNode;
  extraTabs?: readonly { key: string; label: string; content: ReactNode }[];
  onNavigate: (id: string) => void;
  onCompleted: (id: string) => void;
  onLanguageChange: (language: 'en' | 'hi') => void;
}

export function FakeLearningWatch(props: Readonly<WatchProps>) {
  const [open, setOpen] = useState<string | null>(null);
  const active = props.extraTabs?.find((tab) => tab.key === open) ?? props.extraTabs?.[0];
  return (
    <section data-testid="watch" data-current={props.currentId} data-language={props.language} data-start={String(props.startAt)} data-list={props.listSlug}>
      <output data-testid="sidebar-kind">{props.sidebar === null ? 'none' : 'column'}</output>
      {props.sidebar !== null && <div data-testid="side-slot">{props.sidebar}</div>}
      <div data-testid="below-slot">{props.below}</div>
      <div role="tablist">
        {props.extraTabs?.map((tab) => (
          <button key={tab.key} type="button" role="tab" aria-selected={tab.key === active?.key} onClick={() => setOpen(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{active?.content}</div>
      <button type="button" onClick={() => props.onNavigate('b')}>
        go-b
      </button>
      <button type="button" onClick={() => props.onCompleted('a')}>
        complete-a
      </button>
      <button type="button" onClick={() => props.onLanguageChange('hi')}>
        to-hi
      </button>
    </section>
  );
}

export function FakeLearningComments(props: Readonly<{ tutorialId: string; canModerate: boolean; commentCount?: number; highlightCommentId?: string }>) {
  return (
    <div data-testid="comments" data-id={props.tutorialId} data-moderate={String(props.canModerate)} data-count={String(props.commentCount)} data-highlight={props.highlightCommentId ?? ''} />
  );
}

export function FakeLearningAskAi(props: Readonly<{ portal: string; tutorialId: string; language: string; onOpenSource: (source: { tutorial_id: string; start_sec?: number | null }) => void }>) {
  return (
    <div data-testid="ask-ai" data-portal={props.portal} data-id={props.tutorialId} data-language={props.language}>
      <button type="button" onClick={() => props.onOpenSource({ tutorial_id: 'b', start_sec: 42 })}>
        open-source
      </button>
      <button type="button" onClick={() => props.onOpenSource({ tutorial_id: 'b' })}>
        open-source-no-time
      </button>
    </div>
  );
}

export function FakeLearningEngagementBar(props: Readonly<{ shareUrl?: string }>) {
  return <div data-testid="engagement" data-share={props.shareUrl} />;
}
