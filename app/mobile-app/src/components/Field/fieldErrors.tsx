import { createContext, useContext, useEffect, useRef, type ComponentProps } from 'react';
import { Text, type TamaguiTextElement } from 'tamagui';

/** Anything React Native can place on screen (a host Text or View). */
interface Measurable {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
}

const isMeasurable = (node: object): node is Measurable =>
  typeof (node as Partial<Measurable>).measureInWindow === 'function';

/** The form's scroll view, as much of it as the registry needs. */
interface ScrollLike {
  scrollTo?: (options: { y: number; animated?: boolean }) => void;
}

/** How far below the top of the scroll view an error lands, so its field's
 * label and input (above the error line) are on screen too. */
const ERROR_MARGIN = 140;

/**
 * Where a form's field errors are on screen. Each error line registers while it
 * is drawn (FieldErrorText — Field uses it); the form's scroll view hands over
 * itself and the view holding what it scrolls (Create Pod's StepperLayout).
 * `showFirst` scrolls the top-most error into view — the twin of mWeb Create
 * Pod's showFirstError, which can query the DOM instead. An error is placed
 * against the content rather than the screen, so how far the page is scrolled
 * never has to be tracked (a tracked offset is stale right after a step change).
 */
export interface FieldErrorRegistry {
  add: (node: object) => () => void;
  attach: (view: ScrollLike | null) => void;
  attachContent: (node: object | null) => void;
  showFirst: () => void;
}

export function createFieldErrorRegistry(): FieldErrorRegistry {
  const nodes = new Set<object>();
  let view: ScrollLike | null = null;
  let content: object | null = null;
  return {
    add: (node) => {
      nodes.add(node);
      return () => {
        nodes.delete(node);
      };
    },
    attach: (next) => {
      view = next;
    },
    attachContent: (next) => {
      content = next;
    },
    showFirst: () => {
      const scroller = view;
      const measurable = [...nodes].filter(isMeasurable);
      if (!scroller?.scrollTo || !content || !isMeasurable(content) || measurable.length === 0)
        return;
      const scrollTo = scroller.scrollTo.bind(scroller);
      content.measureInWindow((_x, top) => {
        let first = Number.POSITIVE_INFINITY;
        let pending = measurable.length;
        for (const node of measurable) {
          node.measureInWindow((_nx, y) => {
            first = Math.min(first, y);
            pending -= 1;
            if (pending === 0)
              scrollTo({ y: Math.max(0, first - top - ERROR_MARGIN), animated: true });
          });
        }
      });
    },
  };
}

/** Long enough for an accordion that an error just opened to lay its fields out. */
export const ERROR_REVEAL_DELAY_MS = 320;

/** `showFirst`, once the errors a refused submit raised are on screen. */
export function showFirstErrorSoon(registry: FieldErrorRegistry | null): void {
  if (registry) setTimeout(registry.showFirst, ERROR_REVEAL_DELAY_MS);
}

export const FieldErrorContext = createContext<FieldErrorRegistry | null>(null);

/** A field's error line: danger ink, a live alert, and a place in the form's
 * error registry (when one is provided) so a blocked step can scroll to it.
 * Without a registry it is the plain alert text. */
export function FieldErrorText(props: Readonly<ComponentProps<typeof Text>>) {
  const registry = useContext(FieldErrorContext);
  const ref = useRef<TamaguiTextElement>(null);
  useEffect(() => {
    const node = ref.current;
    return node && registry ? registry.add(node) : undefined;
  }, [registry]);
  return <Text ref={ref} role="alert" fontSize={12} color="$danger" {...props} />;
}
