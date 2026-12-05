import { createEvent, fireEvent } from '@testing-library/react';
import { flow } from './automation-fixtures';

/**
 * Drops on `target` at a screen point. jsdom has no DragEvent, so `fireEvent.drop`
 * builds a plain Event and loses clientX/clientY; a real drop always carries them.
 */
export const dropAt = (target: Element, clientX: number, clientY: number, dataTransfer: object) => {
  const event = createEvent.drop(target, { dataTransfer });
  Object.defineProperties(event, { clientX: { value: clientX }, clientY: { value: clientY } });
  fireEvent(target, event);
};

export const BRANCHING = flow({
  nodes: [
    { id: 'trigger', kind: 'trigger', x: 0, y: 0, data: '{"trigger":"INBOUND_MESSAGE"}' },
    { id: 'c1', kind: 'condition', x: 0, y: 150, data: '{"variable":"message.text","operator":"contains","value":"yes"}' },
    { id: 'k1', kind: 'ai_classify', x: 300, y: 150, data: '{"instructions":"Sort","labels":["Sales","Help"]}' },
    { id: 'd1', kind: 'delay', x: 0, y: 300, data: '{"amount":1,"unit":"DAYS"}' },
  ],
  edges: [
    { id: 'e1', source: 'trigger', source_handle: 'next', target: 'c1' },
    { id: 'e2', source: 'c1', source_handle: 'yes', target: 'd1' },
    { id: 'e3', source: 'k1', source_handle: 'label:1', target: 'd1' },
  ],
});
