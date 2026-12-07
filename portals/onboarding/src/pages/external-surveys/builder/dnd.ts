import type { DragEvent } from 'react';
import type { ExternalQuestionType } from '@duncit/gql-types';
import { QUESTION_TYPES } from '../labels';

/**
 * The builder's drag and drop, on the browser's own drag events: a palette
 * element carries a question type, a card's handle carries its position.
 * Each has its own data type, so a drop knows which it got and a file dragged
 * in from the desktop is neither.
 */
export const DRAG_NEW = 'application/x-duncit-survey-question-type';
export const DRAG_MOVE = 'application/x-duncit-survey-question-index';

export type SurveyDrop = { kind: 'new'; type: ExternalQuestionType } | { kind: 'move'; from: number };

export const startNewDrag = (event: DragEvent, type: ExternalQuestionType) => {
  event.dataTransfer.setData(DRAG_NEW, type);
  event.dataTransfer.effectAllowed = 'copy';
};

export const startMoveDrag = (event: DragEvent, index: number) => {
  event.dataTransfer.setData(DRAG_MOVE, String(index));
  event.dataTransfer.effectAllowed = 'move';
};

/** Whether what is being dragged is one of the builder's own (not a file, not text from elsewhere). */
export const isSurveyDrag = (event: DragEvent) => {
  const types = Array.from(event.dataTransfer.types);
  return types.includes(DRAG_NEW) || types.includes(DRAG_MOVE);
};

const isQuestionType = (value: string): value is ExternalQuestionType => (QUESTION_TYPES as readonly string[]).includes(value);

/** What was dropped, or null for anything the builder does not handle. */
export const readDrop = (event: DragEvent): SurveyDrop | null => {
  const type = event.dataTransfer.getData(DRAG_NEW);
  if (type && isQuestionType(type)) return { kind: 'new', type };
  const index = event.dataTransfer.getData(DRAG_MOVE);
  if (index !== '' && Number.isInteger(Number(index))) return { kind: 'move', from: Number(index) };
  return null;
};
