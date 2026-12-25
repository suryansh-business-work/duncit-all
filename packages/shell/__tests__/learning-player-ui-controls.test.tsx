/**
 * The small controls of the Learning player: the labelled icon button, the
 * volume (mute, slider, boost above 100 %), the language switch and the toast.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningIconButton from '../src/learning-player/LearningIconButton';
import LearningLanguageSwitch from '../src/learning-player/LearningLanguageSwitch';
import LearningToast from '../src/learning-player/LearningToast';
import LearningVolume from '../src/learning-player/LearningVolume';
import { LearningStageContext } from '../src/learning-player/learningStage';

describe('LearningIconButton', () => {
  it('is a labelled plain button that hands its click on', async () => {
    const onClick = vi.fn();
    render(
      <LearningIconButton label="Play" onClick={onClick}>
        <span>icon</span>
      </LearningIconButton>,
    );
    const button = screen.getByRole('button', { name: 'Play' });
    expect(button).not.toHaveAttribute('aria-pressed');
    expect(button).not.toHaveAttribute('aria-haspopup');
    expect(button).not.toHaveAttribute('aria-expanded');
    expect(button).toHaveStyle({ color: '#ffffff' });

    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('reports a pressed state only when it is given one', () => {
    const { rerender } = render(
      <LearningIconButton label="Mute" pressed>
        <span>icon</span>
      </LearningIconButton>,
    );
    expect(screen.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'true');

    rerender(
      <LearningIconButton label="Mute" pressed={false}>
        <span>icon</span>
      </LearningIconButton>,
    );
    expect(screen.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('says it opens a menu, and whether that menu is open, only when it is given an expanded state', () => {
    const { rerender } = render(
      <LearningIconButton label="Settings" expanded>
        <span>icon</span>
      </LearningIconButton>,
    );
    const open = screen.getByRole('button', { name: 'Settings' });
    expect(open).toHaveAttribute('aria-haspopup', 'menu');
    expect(open).toHaveAttribute('aria-expanded', 'true');

    rerender(
      <LearningIconButton label="Settings" expanded={false}>
        <span>icon</span>
      </LearningIconButton>,
    );
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not click while it is disabled', async () => {
    const onClick = vi.fn();
    render(
      <LearningIconButton label="Next video" onClick={onClick} disabled>
        <span>icon</span>
      </LearningIconButton>,
    );
    const button = screen.getByRole('button', { name: 'Next video' });
    expect(button).toBeDisabled();
    // A disabled button has pointer-events: none, which is the point of the test; let the click through.
    await userEvent.setup({ pointerEventsCheck: 0 }).click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('adds the style it is given, one object or a list, to its own', () => {
    const { rerender } = render(
      <LearningIconButton label="One" sx={{ marginLeft: '7px' }}>
        <span>icon</span>
      </LearningIconButton>,
    );
    expect(screen.getByRole('button', { name: 'One' })).toHaveStyle({ marginLeft: '7px' });

    rerender(
      <LearningIconButton label="Two" sx={[{ marginLeft: '7px' }, { marginTop: '3px' }]}>
        <span>icon</span>
      </LearningIconButton>,
    );
    expect(screen.getByRole('button', { name: 'Two' })).toHaveStyle({ marginLeft: '7px', marginTop: '3px' });
  });

  it('opens its tooltip inside the stage, so it can be read in full screen', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    render(
      <LearningStageContext.Provider value={stage}>
        <LearningIconButton label="Settings">
          <span>icon</span>
        </LearningIconButton>
      </LearningStageContext.Provider>,
    );
    await userEvent.hover(screen.getByRole('button', { name: 'Settings' }));
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('Settings');
    expect(stage).toContainElement(tip);
    stage.remove();
  });

  it('opens its tooltip on the page when there is no stage around it', async () => {
    render(
      <LearningIconButton label="Settings">
        <span>icon</span>
      </LearningIconButton>,
    );
    await userEvent.hover(screen.getByRole('button', { name: 'Settings' }));
    const tip = await screen.findByRole('tooltip');
    expect(tip.parentElement).toBe(document.body);
  });
});

describe('LearningVolume', () => {
  const slider = () => screen.getByRole('slider', { name: 'Volume', hidden: true });
  const mount = (over: Partial<{ volume: number; muted: boolean }> = {}) => {
    const handlers = { onVolume: vi.fn(), onToggleMute: vi.fn() };
    render(<LearningVolume volume={over.volume ?? 0.8} muted={over.muted ?? false} {...handlers} />);
    return handlers;
  };

  it('offers Mute while the sound is on, with the slider at the volume', () => {
    mount({ volume: 0.8 });
    const mute = screen.getByRole('button', { name: 'Mute' });
    expect(mute).toHaveAttribute('aria-pressed', 'false');
    expect(slider()).toHaveValue('80');
    expect(slider()).toHaveAttribute('aria-valuetext', '80%');
    expect(slider()).toHaveAttribute('max', '300');
  });

  it('toggles the mute from the button', async () => {
    const { onToggleMute } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(onToggleMute).toHaveBeenCalledTimes(1);
  });

  it('shows Unmute, a pressed button and a slider at zero when muted', () => {
    mount({ volume: 0.8, muted: true });
    const unmute = screen.getByRole('button', { name: 'Unmute' });
    expect(unmute).toHaveAttribute('aria-pressed', 'true');
    expect(slider()).toHaveValue('0');
  });

  it('counts a volume of zero as silent even when not muted', () => {
    mount({ volume: 0, muted: false });
    expect(screen.getByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('VolumeOffIcon')).toBeInTheDocument();
  });

  it('draws the speaker that matches the loudness', () => {
    const { rerender } = render(<LearningVolume volume={0.3} muted={false} onVolume={vi.fn()} onToggleMute={vi.fn()} />);
    expect(screen.getByTestId('VolumeDownIcon')).toBeInTheDocument();

    rerender(<LearningVolume volume={0.5} muted={false} onVolume={vi.fn()} onToggleMute={vi.fn()} />);
    expect(screen.getByTestId('VolumeUpIcon')).toBeInTheDocument();

    rerender(<LearningVolume volume={0.3} muted onVolume={vi.fn()} onToggleMute={vi.fn()} />);
    expect(screen.getByTestId('VolumeOffIcon')).toBeInTheDocument();
  });

  it('hands the slider\'s percentage on as a share of normal volume', () => {
    const { onVolume } = mount({ volume: 0.8 });
    fireEvent.change(slider(), { target: { value: '150' } });
    expect(onVolume).toHaveBeenCalledWith(1.5);
  });

  it('shows the boost in percent once the volume goes above 100 %', () => {
    mount({ volume: 2 });
    expect(screen.getByText('200%')).toBeInTheDocument();
    expect(slider()).toHaveValue('200');
  });

  it('shows no boost at 100 % or below, nor while muted', () => {
    const { rerender } = render(<LearningVolume volume={1} muted={false} onVolume={vi.fn()} onToggleMute={vi.fn()} />);
    expect(screen.queryByText('100%')).not.toBeInTheDocument();

    rerender(<LearningVolume volume={2} muted onVolume={vi.fn()} onToggleMute={vi.fn()} />);
    expect(screen.queryByText('200%')).not.toBeInTheDocument();
  });
});

describe('LearningLanguageSwitch', () => {
  it('shows the languages as a group, the current one marked', () => {
    render(<LearningLanguageSwitch languages={['en', 'hi']} current="en" onChange={vi.fn()} />);
    const group = screen.getByRole('group', { name: 'Language' });
    expect(group).toBeInTheDocument();
    const english = screen.getByRole('button', { name: 'English' });
    const hindi = screen.getByRole('button', { name: 'Hindi' });
    expect(english).toHaveTextContent('EN');
    expect(hindi).toHaveTextContent('हिं');
    expect(english).toHaveAttribute('aria-pressed', 'true');
    expect(hindi).toHaveAttribute('aria-pressed', 'false');
  });

  it('changes the language with one tap on the other one', async () => {
    const onChange = vi.fn();
    render(<LearningLanguageSwitch languages={['en', 'hi']} current="en" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hindi' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('hi');
  });

  it('says nothing when the language already playing is tapped again', async () => {
    const onChange = vi.fn();
    render(<LearningLanguageSwitch languages={['en', 'hi']} current="hi" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hindi' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a language the video lacks in view, switched off and saying why', () => {
    render(<LearningLanguageSwitch languages={['en']} current="en" onChange={vi.fn()} />);
    const hindi = screen.getByRole('button', { name: 'Hindi not available' });
    expect(hindi).toBeDisabled();
    expect(hindi).toHaveAttribute('title', 'Hindi not available');
    expect(screen.getByRole('button', { name: 'English' })).toBeEnabled();
  });
});

describe('LearningToast', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps an empty status region on the page when there is no note', () => {
    render(<LearningToast message={null} onDismiss={vi.fn()} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    expect(screen.queryByTestId('learning-toast')).not.toBeInTheDocument();
  });

  it('shows a note in the same region it had before, so a screen reader speaks it', () => {
    const { rerender } = render(<LearningToast message={null} onDismiss={vi.fn()} />);
    const region = screen.getByRole('status');

    rerender(<LearningToast message={{ text: 'Now playing in Hindi' }} onDismiss={vi.fn()} />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Now playing in Hindi');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('runs the note\'s action and then dismisses it', async () => {
    const calls: string[] = [];
    const run = vi.fn(() => calls.push('run'));
    const onDismiss = vi.fn(() => calls.push('dismiss'));
    render(<LearningToast message={{ text: 'Continuing from 1:05', action: { label: 'Start over', run } }} onDismiss={onDismiss} />);

    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['run', 'dismiss']);
  });
});
