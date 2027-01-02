import { AccessibilityInfo, Animated, ScrollView, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { FieldErrorContext, FieldErrorText, createFieldErrorRegistry } from '@/components/Field';
import { StepProgress } from '@/components/create-pod/StepProgress';
import { StepperNotice } from '@/components/create-pod/StepBlockedNotice';
import { StepperActions } from '@/components/create-pod/StepperActions';
import { StepperLayout } from '@/components/create-pod/StepperLayout';
import { Nudge, PopIn, StepTransition } from '@/components/create-pod/motion';
import { UI_MOTION } from '@/components/ui-standard';
import { renderWithProviders } from '@/utils/test-utils';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { firstScreenWithError } from '@/components/create-pod/CreatePodStepper/useStepGate';
import { FreeAcceptCheckbox } from '@/components/create-pod/free-arrangement/FreeAcceptCheckbox';
import { PodProductsField } from '@/components/create-pod/product-picker/PodProductsField';
import { PodModeField } from '@/components/create-pod/steps/PodModeField';
import { blankCreatePodForm, type CreatePodForm } from '@/components/create-pod/create-pod.types';

const NAMES = ['What', 'Where & when', 'Money', 'Details'];

/** The device's reduce-motion answer for the next render. */
function reduceMotion(on: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);
}

afterEach(() => jest.restoreAllMocks());

const scaleOf = (index: number) => {
  const style = screen.getByTestId(`create-pod-progress-fill-${index}`).props.style as {
    transform: [{ scaleX: number }];
  };
  return style.transform[0].scaleX;
};

describe('StepProgress', () => {
  it('names the step in a list, and only done steps are buttons back to themselves', () => {
    const onJump = jest.fn();
    renderWithProviders(<StepProgress step={2} names={NAMES} onJump={onJump} />);
    expect(screen.getByTestId('create-pod-progress')).toHaveProp('aria-label', 'Step 3 of 4');
    expect(screen.getByTestId('create-pod-progress-step-0')).toHaveProp('role', 'button');
    expect(screen.getByTestId('create-pod-progress-step-1')).toHaveProp(
      'aria-label',
      'Go back to Where & when',
    );
    expect(screen.getByTestId('create-pod-progress-step-2')).toHaveProp('role', 'listitem');
    expect(screen.getByTestId('create-pod-progress-step-2')).toHaveProp('accessibilityState', {
      selected: true,
    });
    expect(screen.getByTestId('create-pod-progress-step-3')).toHaveProp('aria-label', 'Details');

    fireEvent.press(screen.getByTestId('create-pod-progress-step-1'));
    expect(onJump).toHaveBeenCalledWith(1);
    // The current and later steps open only through Next.
    fireEvent.press(screen.getByTestId('create-pod-progress-step-3'));
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it('fills the bars of the steps reached and grows the next one in as it opens', async () => {
    reduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    const view = renderWithProviders(<StepProgress step={0} names={NAMES} onJump={jest.fn()} />);
    await act(async () => {});
    expect(scaleOf(0)).toBe(1);
    expect(scaleOf(1)).toBe(0);
    timing.mockClear();
    view.rerender(<StepProgress step={1} names={NAMES} onJump={jest.fn()} />);
    // Only the bar that changed moves: it grows to full on the native driver.
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: UI_MOTION.slow, useNativeDriver: true }),
    );
  });

  it('sets the bars without a run for a reader who asked for less motion', async () => {
    reduceMotion(true);
    const timing = jest.spyOn(Animated, 'timing');
    const view = renderWithProviders(<StepProgress step={1} names={NAMES} onJump={jest.fn()} />);
    await act(async () => {});
    timing.mockClear();
    view.rerender(<StepProgress step={0} names={NAMES} onJump={jest.fn()} />);
    expect(timing).not.toHaveBeenCalled();
  });
});

describe('StepperNotice', () => {
  const base = {
    count: 0,
    signal: 0,
    onShow: jest.fn(),
    publishBlocked: false,
    priceStepName: 'Money',
    onFixPrice: jest.fn(),
  };

  it('shows nothing while the step is not blocked and Create Pod is not held', () => {
    renderWithProviders(<StepperNotice {...base} />);
    expect(screen.queryByTestId('create-pod-step-blocked')).toBeNull();
    expect(screen.queryByTestId('create-pod-publish-blocked')).toBeNull();
  });

  it('counts the details a blocked step waits on, as a live alert, and shows the first', () => {
    const onShow = jest.fn();
    renderWithProviders(
      <StepperNotice {...base} count={2} signal={2} onShow={onShow} publishBlocked />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('2 details need your attention');
    expect(screen.queryByTestId('create-pod-publish-blocked')).toBeNull();
    fireEvent.press(screen.getByTestId('create-pod-step-blocked-action'));
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it('says why Create Pod is held and takes the host to the price', () => {
    const onFixPrice = jest.fn();
    renderWithProviders(<StepperNotice {...base} publishBlocked onFixPrice={onFixPrice} />);
    expect(screen.getByTestId('create-pod-publish-blocked')).toHaveTextContent(
      /Your ticket price doesn't cover the costs yet\./,
    );
    expect(screen.getByText('Go back to Money')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('create-pod-publish-blocked-action'));
    expect(onFixPrice).toHaveBeenCalledTimes(1);
  });
});

describe('StepperActions', () => {
  const actions = (over: Partial<Parameters<typeof StepperActions>[0]> = {}) => (
    <StepperActions
      showBack
      backLabel="Back"
      onBack={jest.fn()}
      isLast={false}
      submitLabel="Create Pod"
      nextLabel="Next"
      busy={false}
      submitDisabled={false}
      onSubmit={jest.fn().mockResolvedValue(undefined)}
      onNext={jest.fn().mockResolvedValue(undefined)}
      {...over}
    />
  );

  it('puts the notice above the buttons', () => {
    renderWithProviders(actions({ notice: <Text testID="notice">why</Text> }));
    expect(screen.getByTestId('notice')).toBeOnTheScreen();
  });

  it('holds Back while a publish is in flight', () => {
    renderWithProviders(actions({ busy: true }));
    expect(screen.getByTestId('create-pod-back')).toHaveProp('aria-disabled', true);
  });
});

describe('motion', () => {
  const slide = () =>
    screen.getByTestId('create-pod-step-transition').props.style as {
      opacity: number;
      transform: [{ translateX: number }];
    };

  it('slides a step in from the side the host is heading, and nudges a notice each way', async () => {
    reduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    const spring = jest.spyOn(Animated, 'spring');
    const setValue = jest.spyOn(Animated.Value.prototype, 'setValue');
    const view = renderWithProviders(
      <StepTransition step={0}>
        <PopIn testID="pop">
          <Text>check</Text>
        </PopIn>
        <Nudge signal={0}>
          <Text>notice</Text>
        </Nudge>
      </StepTransition>,
    );
    await act(async () => {});
    // The check grows in on a spring; a notice that was never blocked stays put.
    expect(spring).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1 }));
    expect(timing).not.toHaveBeenCalled();

    view.rerender(
      <StepTransition step={1}>
        <Nudge signal={1}>
          <Text>notice</Text>
        </Nudge>
      </StepTransition>,
    );
    // Forward: it starts to the right, faded, then slides home and fades in.
    expect(setValue).toHaveBeenCalledWith(24);
    expect(setValue).toHaveBeenCalledWith(0);
    const targets = timing.mock.calls.map(([, config]) => config.toValue);
    expect(targets).toEqual(expect.arrayContaining([0, 1, -6, 6]));
    timing.mockClear();
    view.rerender(
      <StepTransition step={0}>
        <Text>step</Text>
      </StepTransition>,
    );
    // Back: it starts to the left.
    expect(setValue).toHaveBeenCalledWith(-24);
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, duration: UI_MOTION.slow }),
    );
    // The same step again plays nothing.
    timing.mockClear();
    view.rerender(
      <StepTransition step={0}>
        <Text>step</Text>
      </StepTransition>,
    );
    expect(timing).not.toHaveBeenCalled();
    view.unmount();
  });

  it('stays still for a reader who asked for less motion', async () => {
    reduceMotion(true);
    const timing = jest.spyOn(Animated, 'timing');
    const spring = jest.spyOn(Animated, 'spring');
    const view = renderWithProviders(
      <StepTransition step={0}>
        <PopIn testID="pop">
          <Text>check</Text>
        </PopIn>
        <Nudge signal={0}>
          <Text>notice</Text>
        </Nudge>
      </StepTransition>,
    );
    // Once the device's answer is in, nothing moves.
    await act(async () => {});
    timing.mockClear();
    spring.mockClear();
    view.rerender(
      <StepTransition step={1}>
        <PopIn testID="pop">
          <Text>check</Text>
        </PopIn>
        <Nudge signal={3}>
          <Text>notice</Text>
        </Nudge>
      </StepTransition>,
    );
    expect(slide().transform[0].translateX).toBe(0);
    expect(slide().opacity).toBe(1);
    expect(timing).not.toHaveBeenCalled();
    expect(spring).not.toHaveBeenCalled();
  });
});

/** A view that reports where it sits on screen, as React Native's host views do. */
const placed = (y: number) => ({
  measureInWindow: (cb: (x: number, y: number) => void) => cb(0, y),
});

describe('createFieldErrorRegistry', () => {
  it('scrolls the top-most error into view, below a margin for its label', () => {
    const registry = createFieldErrorRegistry();
    const scrollTo = jest.fn();
    registry.attach({ scrollTo });
    registry.attachContent(placed(100));
    registry.add(placed(900));
    const remove = registry.add(placed(500));
    registry.add({}); // not on screen: ignored
    registry.showFirst();
    // 500 - 100 down the content, less 140 of margin.
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 260, animated: true });
    remove();
    registry.showFirst();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 660, animated: true });
  });

  it('lands on the same place however far the page is already scrolled', () => {
    const registry = createFieldErrorRegistry();
    const scrollTo = jest.fn();
    registry.attach({ scrollTo });
    // Scrolled 1200 down: the content and the error both sit that much higher.
    registry.attachContent(placed(100 - 1200));
    registry.add(placed(500 - 1200));
    registry.showFirst();
    expect(scrollTo).toHaveBeenCalledWith({ y: 260, animated: true });
  });

  it('never scrolls above the top', () => {
    const registry = createFieldErrorRegistry();
    const scrollTo = jest.fn();
    registry.attach({ scrollTo });
    registry.attachContent(placed(100));
    registry.add(placed(120));
    registry.showFirst();
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
  });

  it('does nothing without a scroll view, content it can measure, or an error', () => {
    const registry = createFieldErrorRegistry();
    const scrollTo = jest.fn();
    registry.add(placed(500));
    registry.showFirst();
    registry.attach({ scrollTo });
    registry.showFirst();
    registry.attachContent({});
    registry.showFirst();
    const empty = createFieldErrorRegistry();
    empty.attach({ scrollTo });
    empty.attachContent(placed(0));
    empty.showFirst();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe('FieldErrorText', () => {
  it('is a live alert that joins the form registry while it is drawn', () => {
    const registry = createFieldErrorRegistry();
    const add = jest.spyOn(registry, 'add');
    const view = renderWithProviders(
      <FieldErrorContext.Provider value={registry}>
        <FieldErrorText testID="err">Pick a club</FieldErrorText>
      </FieldErrorContext.Provider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a club');
    expect(add).toHaveBeenCalledTimes(1);
    // Its place is given back as it goes, so a later Show me skips it.
    const remove = jest.fn();
    add.mockReturnValueOnce(remove);
    view.unmount();
  });

  it('is the plain alert text outside a form registry', () => {
    renderWithProviders(<FieldErrorText>Pick a club</FieldErrorText>);
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a club');
  });
});

describe('StepperLayout with an error registry', () => {
  it('hands the registry its scroll view and the view holding what it scrolls', () => {
    const registry = createFieldErrorRegistry();
    const attach = jest.spyOn(registry, 'attach');
    const attachContent = jest.spyOn(registry, 'attachContent');
    renderWithProviders(
      <StepperLayout footer={<Text>Next</Text>} errors={registry}>
        <Text>step</Text>
      </StepperLayout>,
    );
    expect(attach).toHaveBeenCalledWith(expect.anything());
    expect(attachContent).toHaveBeenCalledWith(expect.anything());
    expect(screen.UNSAFE_getByType(ScrollView).props.keyboardShouldPersistTaps).toBe('handled');
  });
});

describe('firstScreenWithError', () => {
  it('names the earliest screen holding an error, else the fallback', () => {
    const error = { type: 'x' };
    expect(firstScreenWithError({ pod_title: error, club_id: error }, 'review')).toBe('place');
    expect(firstScreenWithError({ host_category_key: error }, 'review')).toBe('category');
    expect(firstScreenWithError({}, 'offer')).toBe('offer');
    // The free reason is asked beside a free venue offer, else under the ticket.
    expect(firstScreenWithError({ free_reason: error }, 'review', true)).toBe('offer');
    expect(firstScreenWithError({ free_reason: error }, 'review')).toBe('ticket');
  });
});

describe('error lines join the form registry', () => {
  function AcceptHarness() {
    const form = useForm<{ free_accepted: boolean }>({ defaultValues: { free_accepted: false } });
    useEffect(() => form.setError('free_accepted', { message: 'Accept the free policy' }), [form]);
    return <FreeAcceptCheckbox control={form.control} name="free_accepted" testID="accept" />;
  }

  it('registers the free-policy and product errors so Show me can reach them', async () => {
    const registry = createFieldErrorRegistry();
    const add = jest.spyOn(registry, 'add');
    renderWithProviders(
      <FieldErrorContext.Provider value={registry}>
        <AcceptHarness />
        <PodProductsField value={[]} onChange={jest.fn()} products={[]} error="Pick a quantity" />
      </FieldErrorContext.Provider>,
    );
    expect(await screen.findByTestId('accept-error')).toHaveTextContent('Accept the free policy');
    expect(screen.getByTestId('product-error')).toHaveTextContent('Pick a quantity');
    expect(add).toHaveBeenCalledTimes(2);
  });
});

describe('PodModeField', () => {
  let formRef: CreatePodForm | undefined;
  function ModeHarness({ pinnedClub }: Readonly<{ pinnedClub: boolean }>) {
    const form = useForm({
      defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', club_id: 'club-1' },
    });
    formRef = form as unknown as CreatePodForm;
    return <PodModeField form={formRef} pinnedClub={pinnedClub} />;
  }

  it('offers both modes as one radio choice, each saying what it means', () => {
    renderWithProviders(<ModeHarness pinnedClub={false} />);
    expect(screen.getByTestId('create-pod-mode')).toHaveProp('role', 'radiogroup');
    expect(screen.getByTestId('create-pod-mode-PHYSICAL')).toHaveProp(
      'aria-label',
      'Physical, Meet at a partner venue',
    );
    expect(screen.getByTestId('create-pod-mode-PHYSICAL')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('create-pod-mode-PHYSICAL-check')).toBeOnTheScreen();
    expect(screen.queryByTestId('create-pod-mode-VIRTUAL-check')).toBeNull();
  });

  it('keeps the club when the mode already on is pressed, and drops it on a switch', () => {
    renderWithProviders(<ModeHarness pinnedClub={false} />);
    fireEvent.press(screen.getByTestId('create-pod-mode-PHYSICAL'));
    expect(formRef?.getValues('club_id')).toBe('club-1');
    fireEvent.press(screen.getByTestId('create-pod-mode-VIRTUAL'));
    expect(formRef?.getValues('pod_mode')).toBe('VIRTUAL');
    expect(formRef?.getValues('club_id')).toBe('');
    expect(screen.getByTestId('create-pod-mode-VIRTUAL')).toHaveProp('aria-checked', true);
  });

  it("keeps a Club Admin's pinned club through a switch", () => {
    renderWithProviders(<ModeHarness pinnedClub />);
    fireEvent.press(screen.getByTestId('create-pod-mode-VIRTUAL'));
    expect(formRef?.getValues('pod_mode')).toBe('VIRTUAL');
    expect(formRef?.getValues('club_id')).toBe('club-1');
  });
});
