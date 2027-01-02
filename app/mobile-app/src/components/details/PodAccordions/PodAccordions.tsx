import { useMemo, useState, type ReactNode } from 'react';
import { YStack } from 'tamagui';

import type { PodDetail, PodPerson } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { Accordion } from '@/components/details/Accordion';
import { SectionHeader } from '@/components/SectionHeader';
import { AIRY_SPACE } from '@/components/ui-standard';

import { buildPodSections, type Section } from './buildPodSections';
import { RiseItem } from '@/animations/RiseItem';

/** One section, always open: its title over its content. */
function OpenSection({ section }: Readonly<{ section: Section }>) {
  return (
    <YStack
      testID={`accordion-${section.id}`}
      gap={AIRY_SPACE.title}
      paddingHorizontal={AIRY_SPACE.gutter}
    >
      <SectionHeader title={section.title} />
      {section.content}
    </YStack>
  );
}

/** Everything under the pod's ticket: about, what it offers, its hosts, then the
 * page's own cards (`children`: the shop, the booking terms), its club, and the
 * details that open from a row (payment, club admins, terms, charges). RN port
 * of mWeb's PodDetailAccordions. */
export function PodAccordions({
  pod,
  people,
  categoryCrumbs,
  isFree,
  gstPct,
  currency,
  onOpenClub,
  onOpenProfile,
  children,
}: Readonly<{
  pod: PodDetail;
  people: PodPerson[];
  categoryCrumbs: readonly string[];
  isFree: boolean;
  gstPct: number;
  currency: string;
  onOpenClub: () => void;
  onOpenProfile: (userId: string) => void;
  children?: ReactNode;
}>) {
  const { accent, success } = useThemeColors();
  const { t } = useTranslation();

  const sections: Section[] = useMemo(
    () =>
      buildPodSections({
        pod,
        people,
        categoryCrumbs,
        isFree,
        gstPct,
        currency,
        onOpenClub,
        onOpenProfile,
        primary: accent,
        success,
        t,
      }),
    [
      pod,
      people,
      categoryCrumbs,
      isFree,
      gstPct,
      currency,
      onOpenClub,
      onOpenProfile,
      accent,
      success,
      t,
    ],
  );

  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const shown = sections.filter((s) => !s.row);

  return (
    <>
      {shown
        .filter((s) => s.id !== 'club')
        .map((s, index) => (
          <RiseItem key={s.id} index={index}>
            <OpenSection section={s} />
          </RiseItem>
        ))}
      {children}
      {shown
        .filter((s) => s.id === 'club')
        .map((s) => (
          <OpenSection key={s.id} section={s} />
        ))}
      <YStack paddingHorizontal={AIRY_SPACE.gutter}>
        {sections
          .filter((s) => s.row)
          .map((s) => (
            <Accordion
              key={s.id}
              plain
              title={s.title}
              icon={s.icon}
              open={open.has(s.id)}
              onToggle={() => toggle(s.id)}
              testID={`accordion-${s.id}`}
            >
              {s.content}
            </Accordion>
          ))}
      </YStack>
    </>
  );
}
