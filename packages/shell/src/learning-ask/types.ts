/** Where in a video an answer came from (`LearningAiSource` on the wire). */
export interface LearningAiSource {
  tutorial_id: string;
  title: string;
  portal: string;
  start_sec: number;
  snippet: string;
  /** The person has watched this video (either language). */
  watched: boolean;
}

/** One line of the chat as the server keeps it (`LearningAiMessage`). */
export interface LearningAiMessage {
  id: string;
  /** `user` or `assistant`. */
  role: string;
  content: string;
  sources: LearningAiSource[];
  follow_ups: string[];
  used_watched_only: boolean;
  created_at: string;
}

export interface LearningAiThread {
  thread_id: string;
  portal: string | null;
  tutorial_id: string | null;
  messages: LearningAiMessage[];
}

/** What a question is answered with (`LearningAiAnswer`). */
export interface LearningAiAnswer {
  answer: string;
  sources: LearningAiSource[];
  used_watched_only: boolean;
  thread_id: string;
  follow_ups: string[];
}

export interface LearningAiThreadData {
  learningAiThread: LearningAiThread | null;
}

export interface AskLearningAiData {
  askLearningAi: LearningAiAnswer;
}

export interface ClearLearningAiThreadData {
  clearLearningAiThread: boolean;
}

/** The moment of a video an answer points at, handed to `onOpenSource`. */
export interface LearningAskSource {
  tutorial_id: string;
  start_sec: number;
}

export interface LearningAskAiProps {
  /** Ask about the videos of one console (crm, finance, ...). Left out: every video the person may watch. */
  portal?: string;
  /** Ask about this one video. Wins over `portal`. */
  tutorialId?: string;
  /** The language of the page; a Hindi-script question answers in Hindi whatever this says. */
  language?: 'en' | 'hi';
  /** A source chip was pressed: open that video at that second. */
  onOpenSource: (source: LearningAskSource) => void;
  /** `drawer` fills a drawer's height and keeps its own header compact; `panel` sits inside a page. */
  variant?: 'panel' | 'drawer';
}

/** What the chat shows of a message; a line this page just added has a local id, one read back from the server has the server's. */
export type ChatLine = Omit<LearningAiMessage, 'created_at'>;
