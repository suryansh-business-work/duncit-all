import { createContext, useContext, type ReactNode } from 'react';
import type { CreatePodScreen } from '@duncit/utils';

/** The stepper's current screen; null outside it, where a step draws whole. */
export const CreatePodScreenContext = createContext<CreatePodScreen | null>(null);

export const useCreatePodScreen = () => useContext(CreatePodScreenContext);

interface Props {
  name: CreatePodScreen | readonly CreatePodScreen[];
  children: ReactNode;
}

/** Draws its part of a step only on the named screen. The values live in the
 * form, so leaving a screen loses nothing. Native twin: ScreenGate. */
export default function OnScreen({ name, children }: Readonly<Props>) {
  const screen = useCreatePodScreen();
  const names: readonly CreatePodScreen[] = typeof name === 'string' ? [name] : name;
  return screen === null || names.includes(screen) ? <>{children}</> : null;
}
