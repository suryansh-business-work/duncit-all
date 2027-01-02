import { useState, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod.types';
import { CreatePodStart } from './CreatePodStart';

interface Props {
  /** A new pod with nothing chosen for it yet: no draft, copy, request or picked venue. */
  fresh: boolean;
  hostCategories: readonly CreatePodHostCategory[];
  categoryIcons?: CreatePodCategoryIcon[];
  currencySymbol: string;
  /** Drawn above the Start screen (the commission offer), scrolling with it. */
  header?: ReactNode;
  /** The stepper, given the category picked on the Start screen (null for none). */
  children: (categoryKey: string | null) => ReactNode;
}

/**
 * Shows the Start screen before a fresh pod's stepper, and the stepper at once
 * for anything else (a resumed draft, Host Again, a Pod Request, a picked
 * venue). Repeating a pod opens Host Again on it as a new Create Pod screen
 * in place of this one, as the pod's own "Host again" does. mWeb twin:
 * CreatePodStartGate.
 */
export function CreatePodStartGate({
  fresh,
  hostCategories,
  categoryIcons,
  currencySymbol,
  header,
  children,
}: Readonly<Props>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [choice, setChoice] = useState<{ category: string | null } | null>(
    fresh ? null : { category: null },
  );
  if (choice) return <>{children(choice.category)}</>;
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      {header}
      <CreatePodStart
        hostCategories={hostCategories}
        categoryIcons={categoryIcons}
        currencySymbol={currencySymbol}
        onRepeat={(podId) => navigation.replace('CreatePod', { hostAgainPodId: podId })}
        onCategory={(category) => setChoice({ category })}
        onScratch={() => setChoice({ category: null })}
      />
    </ScrollView>
  );
}
