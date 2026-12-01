import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CombinedGraphQLErrors } from '@apollo/client';
import { NotifyHost } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { ALL_PERMISSIONS, accessAnswer, fakeServer, refuse, renderSimulator } from '../mocks/simulator.mock';
import { graphQlFailure } from '../mocks/portal-security.mock';
import EnvironmentChip from '../../src/pages/app-web-simulator/shared/EnvironmentChip';
import { RequirePermission, useSimulatorAccess } from '../../src/pages/app-web-simulator/shared/access';
import { clock, fileSize, pixels, preciseClock } from '../../src/pages/app-web-simulator/shared/format';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../../src/pages/app-web-simulator/shared/labels';
import { SIMULATOR_PATHS, generationPath, scenarioPath, sessionPath, videoPath } from '../../src/pages/app-web-simulator/shared/paths';
import { useSimulatorAction } from '../../src/pages/app-web-simulator/shared/useSimulatorAction';

const page = (permission: string) => (
  <RequirePermission permission={permission}>
    <p>the page</p>
  </RequirePermission>
);

describe('RequirePermission', () => {
  it('waits for the answer, then shows the page to somebody who holds the permission', async () => {
    renderSimulator(page('simulator.view'), fakeServer({ TechMySimulatorAccess: accessAnswer() }));
    expect(screen.queryByText('the page')).not.toBeInTheDocument();
    expect(await screen.findByText('the page')).toBeInTheDocument();
  });

  it('shows a sentence instead of the page to somebody who does not', async () => {
    renderSimulator(page('simulator.settings.manage'), fakeServer({ TechMySimulatorAccess: accessAnswer() }));
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument();
    expect(screen.queryByText('the page')).not.toBeInTheDocument();
  });

  it('shows the server’s reason when the question itself is refused', async () => {
    renderSimulator(page('simulator.view'), fakeServer({ TechMySimulatorAccess: refuse('You may not open the simulator.', 'FORBIDDEN') }));
    expect(await screen.findByText('You may not open the simulator.')).toBeInTheDocument();
    expect(screen.queryByText('the page')).not.toBeInTheDocument();
  });
});

describe('useSimulatorAccess', () => {
  function Probe() {
    const { can, isAdmin, access } = useSimulatorAccess();
    return <p>{`${access?.user_id ?? 'nobody'} ${isAdmin} ${can('simulator.launch')} ${can('simulator.settings.manage')}`}</p>;
  }

  it('answers no to everything until the server has said yes', async () => {
    renderSimulator(<Probe />, fakeServer({ TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS, true) }));
    expect(screen.getByText('nobody false false false')).toBeInTheDocument();
    expect(await screen.findByText('me true true false')).toBeInTheDocument();
  });
});

describe('formats', () => {
  it('writes a length as minutes, and as hours from one hour on', () => {
    expect([clock(0), clock(5_900), clock(83_400), clock(3_723_000), clock(-1)]).toEqual(['0:00', '0:05', '1:23', '1:02:03', '0:00']);
  });

  it('keeps tenths of a second for a place on a timeline', () => {
    expect([preciseClock(83_450), preciseClock(-20)]).toEqual(['1:23.4', '0:00.0']);
  });

  it('writes a size in the unit it reads best in', () => {
    expect([fileSize(0), fileSize(900), fileSize(1_572_864), fileSize(20 * 1024 * 1024), fileSize(1024 ** 6)]).toEqual(['0 B', '900 B', '1.5 MB', '20 MB', '1048576 TB']);
  });

  it('writes a screen size', () => {
    expect(pixels(412, 915)).toBe('412 × 915');
  });
});

describe('labels', () => {
  const t = (key: string) => `t:${key}`;

  it('translates a value it knows and shows one it does not as the server sent it', () => {
    expect(labelOf(ENVIRONMENT_KEY, 'STAGING', t)).toBe('t:simulator.environment.staging');
    expect(labelOf(ENVIRONMENT_KEY, 'MOON', t)).toBe('MOON');
  });

  it('turns a map into options in its own order', () => {
    expect(optionsOf({ A: 'a', B: 'b' }, t)).toEqual([
      { value: 'A', label: 't:a' },
      { value: 'B', label: 't:b' },
    ]);
  });

  it('colours production as an error and staging as information', () => {
    render(
      <>
        <EnvironmentChip environment="PRODUCTION" />
        <EnvironmentChip environment="STAGING" />
      </>,
    );
    expect(screen.getByText('Production').closest('.MuiChip-root')).toHaveClass('MuiChip-colorError');
    expect(screen.getByText('Staging').closest('.MuiChip-root')).toHaveClass('MuiChip-colorInfo');
  });
});

describe('paths', () => {
  it('puts every detail page under its list', () => {
    expect([sessionPath('1'), scenarioPath('new'), videoPath('2'), generationPath('3')]).toEqual([
      `${SIMULATOR_PATHS.launch}/1`,
      `${SIMULATOR_PATHS.scenarios}/new`,
      `${SIMULATOR_PATHS.editor}/2`,
      `${SIMULATOR_PATHS.generation}/3`,
    ]);
  });
});

describe('useSimulatorAction', () => {
  function Probe({ work, done, onEnd }: Readonly<{ work: () => Promise<string>; done?: string; onEnd: (result: string | null) => void }>) {
    const { busy, run } = useSimulatorAction('Probe');
    return (
      <>
        <button type="button" disabled={busy} onClick={() => run('work', work, done).then(onEnd)}>
          go
        </button>
        <NotifyHost />
      </>
    );
  }

  it('is busy while the work runs, then says it is done and returns the result', async () => {
    let finish: (value: string) => void = () => undefined;
    const onEnd = vi.fn();
    render(<Probe work={() => new Promise((resolve) => { finish = resolve; })} done="Saved." onEnd={onEnd} />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('button', { name: 'go' })).toBeDisabled();
    finish('result');
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(onEnd).toHaveBeenCalledWith('result');
    expect(screen.getByRole('button', { name: 'go' })).toBeEnabled();
  });

  it('says nothing when there is nothing to say', async () => {
    const onEnd = vi.fn();
    render(<Probe work={async () => 'quiet'} onEnd={onEnd} />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledWith('quiet'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the server’s reason, logs its code and returns null when it was refused', async () => {
    const logged = vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
    const onEnd = vi.fn();
    const work = async () => {
      throw graphQlFailure('CONFLICT', 'Every simulator is in use.');
    };
    render(<Probe work={work} done="Saved." onEnd={onEnd} />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(await screen.findByText('Every simulator is in use.')).toBeInTheDocument();
    expect(onEnd).toHaveBeenCalledWith(null);
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
    expect(logged).toHaveBeenCalledWith('Probe', 'work', expect.objectContaining({ code: 'CONFLICT' }));
    logged.mockRestore();
  });

  it('says so, with no code to log, when the server could not be reached or its error carries none', async () => {
    const logged = vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
    const work = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockRejectedValueOnce(new CombinedGraphQLErrors({ errors: [{ message: 'No extensions here' }] }));
    const onEnd = vi.fn();
    render(<Probe work={work} onEnd={onEnd} />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(await screen.findByText('No extensions here')).toBeInTheDocument();
    expect(logged.mock.calls.map(([, , detail]) => (detail as { code: unknown }).code)).toEqual([undefined, undefined]);
    expect(onEnd).toHaveBeenLastCalledWith(null);
    logged.mockRestore();
  });
});
