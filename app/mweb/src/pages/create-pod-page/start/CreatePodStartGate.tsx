import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { HOST_AGAIN_PARAM } from '@duncit/utils';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod/create-pod.types';
import CreatePodStart from './CreatePodStart';

interface Props {
  /** A new pod with nothing chosen for it yet: no draft, copy, request or picked venue. */
  fresh: boolean;
  hostCategories: readonly CreatePodHostCategory[];
  categoryIcons?: CreatePodCategoryIcon[];
  /** The stepper, given the category picked on the Start screen (null for none). */
  children: (categoryKey: string | null) => ReactNode;
}

/**
 * Shows the Start screen before a fresh pod's stepper, and the stepper at once
 * for anything else (a resumed draft, Host Again, a Pod Request, a picked
 * venue). Repeating a pod opens Host Again on it under a new draft id, as the
 * pod's own "Host again" does. Native twin: CreatePodStartGate.
 */
export default function CreatePodStartGate({ fresh, hostCategories, categoryIcons, children }: Readonly<Props>) {
  const navigate = useNavigate();
  const [choice, setChoice] = useState<{ category: string | null } | null>(fresh ? null : { category: null });
  if (choice) return <>{children(choice.category)}</>;
  return (
    <CreatePodStart
      hostCategories={hostCategories}
      categoryIcons={categoryIcons}
      onRepeat={(podId) => navigate(`/create-pod?${HOST_AGAIN_PARAM}=${encodeURIComponent(podId)}`, { replace: true })}
      onCategory={(category) => setChoice({ category })}
      onScratch={() => setChoice({ category: null })}
    />
  );
}
