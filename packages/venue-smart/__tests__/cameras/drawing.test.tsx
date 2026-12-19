import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { frameRectPolygon } from '@duncit/utils';
import { VenueSmartCamera } from '../../src/cameras';
import { LIVE, m, makeHost, mountFloor, q, sentAs, serverError, type SentOperation } from '../common/floor';
import { camera, cameraAnswer, sizeBoard } from './cameraFixtures';

const mount = (answers: Record<string, unknown>, sent: SentOperation[] = []) => {
  const host = makeHost();
  mountFloor(<VenueSmartCamera cameraId="cam-1" live={LIVE} {...host} />, { sent, answers: answers as Record<string, Record<string, unknown>> });
  return host;
};

/** Drags on the board between two pixel points (the board is 200 by 100). */
const drag = (board: HTMLElement, from: [number, number], to: [number, number]) => {
  fireEvent.pointerDown(board, { clientX: from[0], clientY: from[1], pointerId: 1 });
  fireEvent.pointerMove(board, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.pointerUp(board, { clientX: to[0], clientY: to[1], pointerId: 1 });
};

const board = async (testId: string) => {
  const element = await screen.findByTestId(testId);
  sizeBoard(element);
  return element;
};

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
});

describe('Counting line: drawing with the mouse or a finger', () => {
  it('draws the line across the doorway, fills the typed fields, swaps sides and saves it in fractions', async () => {
    const sent: SentOperation[] = [];
    const capture = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { value: capture, configurable: true });
    mount({ VenueSmartCamera: cameraAnswer(), SetVenueSmartCameraLine: m({ setVenueCameraLine: camera({ counting_line: { x1: 0.1, y1: 0.5, x2: 1, y2: 0.5, in_side: 'RIGHT' } }) }) }, sent);
    const area = await board('camera-line-board');
    expect(area).toHaveAccessibleName('Camera picture. Drag across the doorway to draw the counting line.');
    expect(screen.getByTestId('camera-line-save')).toBeDisabled();
    // Past the right edge is clamped to the picture.
    drag(area, [20, 50], [260, 50]);
    expect(capture).toHaveBeenCalledWith(1);
    expect(within(area).getByTestId('camera-line-drawn')).toHaveTextContent('Inside');
    const points = screen.getByTestId('camera-line-points');
    expect(within(points).getByLabelText('Start, across (%)')).toHaveValue('10');
    expect(within(points).getByLabelText('End, across (%)')).toHaveValue('100');
    fireEvent.click(screen.getByTestId('camera-line-swap'));
    fireEvent.click(screen.getByTestId('camera-line-save'));
    expect(await screen.findByTestId('camera-line-saved')).toHaveTextContent('Saved.');
    expect(sentAs(sent, 'SetVenueSmartCameraLine')).toEqual([{ id: 'cam-1', line: { x1: 0.1, y1: 0.5, x2: 1, y2: 0.5, in_side: 'RIGHT' } }]);
  });

  it('refuses a line too short to tell in from out, and a move with no press draws nothing', async () => {
    mount({ VenueSmartCamera: cameraAnswer() });
    const area = await board('camera-line-board');
    fireEvent.pointerMove(area, { clientX: 100, clientY: 50, pointerId: 1 });
    expect(within(area).queryByTestId('camera-line-drawn')).toBeNull();
    drag(area, [100, 50], [102, 50]);
    expect(screen.getByTestId('camera-line-short')).toHaveTextContent('Draw a longer line across the doorway.');
    expect(within(area).queryByTestId('camera-line-drawn')).toBeNull();
    expect(screen.getByTestId('camera-line-save')).toBeDisabled();
    expect(screen.getByTestId('camera-line-swap')).toBeDisabled();
  });

  it('says why a line did not save', async () => {
    mount({ VenueSmartCamera: cameraAnswer(), SetVenueSmartCameraLine: serverError('BAD_USER_INPUT', 'Line is outside the picture') });
    drag(await board('camera-line-board'), [20, 50], [180, 50]);
    fireEvent.click(screen.getByTestId('camera-line-save'));
    expect(await screen.findByTestId('camera-line-error')).toHaveTextContent('Line is outside the picture');
    expect(screen.queryByTestId('camera-line-saved')).toBeNull();
  });
});

describe('Counting line: the keyboard way', () => {
  it('draws from four typed percents', async () => {
    mount({ VenueSmartCamera: cameraAnswer() });
    const points = await screen.findByTestId('camera-line-points');
    const type = (label: string, value: string) => fireEvent.change(within(points).getByLabelText(label), { target: { value } });
    type('Start, across (%)', '20');
    type('Start, down (%)', '40');
    type('End, across (%)', '80');
    type('End, down (%)', '40');
    fireEvent.click(within(points).getByRole('button', { name: 'Use these points' }));
    expect(await screen.findByTestId('camera-line-drawn')).toBeInTheDocument();
    expect(screen.getByTestId('camera-line-save')).toBeEnabled();
  });

  it('refuses a percent outside 0 to 100', async () => {
    mount({ VenueSmartCamera: cameraAnswer() });
    const points = await screen.findByTestId('camera-line-points');
    fireEvent.change(within(points).getByLabelText('Start, across (%)'), { target: { value: '120' } });
    fireEvent.click(within(points).getByRole('button', { name: 'Use these points' }));
    expect((await within(points).findAllByText('Enter a number from 0 to 100.')).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('camera-line-drawn')).toBeNull();
  });
});

describe('Counting line: a saved one', () => {
  const saved = { counting_line: { x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, in_side: 'RIGHT' } };

  it('opens on the saved line and its sides, and removes it', async () => {
    const sent: SentOperation[] = [];
    mount({ VenueSmartCamera: cameraAnswer(saved), SetVenueSmartCameraLine: m({ setVenueCameraLine: camera() }) }, sent);
    expect(await screen.findByTestId('camera-line-drawn')).toBeInTheDocument();
    expect(screen.getByTestId('camera-line-test-where')).toHaveTextContent('start counting on the phone that runs this camera');
    expect(within(screen.getByTestId('camera-line-points')).getByLabelText('End, across (%)')).toHaveValue('90');
    fireEvent.click(screen.getByTestId('camera-line-remove'));
    expect(await screen.findByTestId('camera-line-saved')).toBeInTheDocument();
    expect(sentAs(sent, 'SetVenueSmartCameraLine')).toEqual([{ id: 'cam-1', line: null }]);
    expect(screen.queryByTestId('camera-line-drawn')).toBeNull();
  });
});

describe('Counting line: the main camera of a door', () => {
  it('says this camera counts the door, and where its line is tested once there is one', async () => {
    mount({ VenueSmartCamera: cameraAnswer() });
    expect(await screen.findByTestId('camera-main')).toHaveTextContent('This is the main camera for Main door.');
    expect(screen.queryByTestId('camera-make-main')).toBeNull();
    expect(screen.queryByTestId('camera-line-test-where')).toBeNull();
  });

  it('makes a second camera the main one', async () => {
    const sent: SentOperation[] = [];
    mount({ VenueSmartCamera: cameraAnswer({ is_primary: false }), SaveVenueSmartCamera: m({ saveVenueCameraSource: camera() }) }, sent);
    expect(await screen.findByTestId('camera-main')).toHaveTextContent('Another camera counts visitors at Main door, not this one.');
    fireEvent.click(screen.getByRole('button', { name: 'Count visitors with this camera' }));
    await waitFor(() => expect(screen.getByTestId('camera-main')).toHaveTextContent('This is the main camera for Main door.'));
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toEqual([{ input: expect.objectContaining({ id: 'cam-1', is_primary: true, name: 'Front door', area: 'Main door' }) }]);
  });

  it('names a camera with no door by itself, and says why it was refused', async () => {
    mount({ VenueSmartCamera: cameraAnswer({ is_primary: false, area: '' }), SaveVenueSmartCamera: serverError('FORBIDDEN', 'You cannot change this camera') });
    expect(await screen.findByTestId('camera-main')).toHaveTextContent('visitors at Front door');
    fireEvent.click(screen.getByTestId('camera-make-main'));
    expect(await screen.findByTestId('camera-main-error')).toHaveTextContent('You cannot change this camera');
    expect(screen.getByTestId('camera-make-main')).toBeEnabled();
  });
});

describe('Table zones', () => {
  const zone = { table_id: 't-1', table_label: 'T1', polygon: frameRectPolygon({ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.3 }), occupied_after_sec: 30, vacant_after_sec: 60 };
  const zonesCamera = (over: Record<string, unknown> = {}) => camera({ purpose: 'TABLES', kind: 'PHONE', network: null, processor_device_id: null, capture_device_id: 'd-5', table_zones: [zone], ...over });
  const answers = (over: Record<string, unknown> = {}) => ({
    VenueSmartCamera: q({ venueCameraSource: zonesCamera(over) }),
    VenueSmartZoneTables: q({ venueTables: { tables: [{ id: 't-1', label: 'T1' }, { id: 't-2', label: 'T2' }] } }),
  });

  const pickTable = async (name: string) => {
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Which table?' }));
    fireEvent.click(await screen.findByRole('option', { name }));
  };

  it('opens on the saved box with its edges typed in, and saves a new box for another table, keeping the old one waiting times', async () => {
    const sent: SentOperation[] = [];
    mount({ ...answers(), SetVenueSmartTableZones: m({ setVenueTableZones: zonesCamera() }) }, sent);
    const area = await board('camera-zones-board');
    expect(within(area).getByTestId('zone-t-1')).toHaveTextContent('T1');
    expect(screen.getByText('Drag again to redraw the box around T1.')).toBeInTheDocument();
    const points = screen.getByTestId('camera-zones-points');
    expect(within(points).getByLabelText('Left (%)')).toHaveValue('10');
    expect(within(points).getByLabelText('Bottom (%)')).toHaveValue('30');

    await pickTable('T2');
    expect(screen.getByText('Drag a box around T2 on the picture.')).toBeInTheDocument();
    expect(area).toHaveAccessibleName('Camera picture. Drag a box around T2.');
    fireEvent.pointerDown(area, { clientX: 100, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(area, { clientX: 160, clientY: 90, pointerId: 1 });
    // The box shows while it is dragged.
    expect(within(area).getByTestId('zone-t-2')).toBeInTheDocument();
    fireEvent.pointerUp(area, { clientX: 160, clientY: 90, pointerId: 1 });
    fireEvent.click(screen.getByTestId('camera-zones-save'));
    expect(await screen.findByTestId('camera-zones-saved')).toHaveTextContent('Saved.');
    expect(sentAs(sent, 'SetVenueSmartTableZones')).toEqual([
      {
        id: 'cam-1',
        zones: [
          { table_id: 't-1', polygon: zone.polygon, occupied_after_sec: 30, vacant_after_sec: 60 },
          { table_id: 't-2', polygon: frameRectPolygon({ x: 0.5, y: 0.5 }, { x: 0.8, y: 0.9 }) },
        ],
      },
    ]);
  });

  it('refuses a box too small to be a table', async () => {
    mount(answers({ table_zones: [] }));
    const area = await board('camera-zones-board');
    drag(area, [100, 50], [102, 51]);
    expect(screen.getByTestId('camera-zones-small')).toHaveTextContent('Draw a bigger box around the table.');
    expect(within(area).queryByTestId('zone-t-1')).toBeNull();
    expect(screen.queryByTestId('camera-zones-remove')).toBeNull();
  });

  it('draws a box from typed edges, and removes a box', async () => {
    const sent: SentOperation[] = [];
    mount({ ...answers(), SetVenueSmartTableZones: m({ setVenueTableZones: zonesCamera() }) }, sent);
    await pickTable('T2');
    const points = screen.getByTestId('camera-zones-points');
    const type = (label: string, value: string) => fireEvent.change(within(points).getByLabelText(label), { target: { value } });
    type('Left (%)', '50');
    type('Top (%)', '50');
    type('Right (%)', '70');
    type('Bottom (%)', '80');
    fireEvent.click(within(points).getByRole('button', { name: 'Use these points' }));
    expect(await screen.findByTestId('zone-t-2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove the box around T2' }));
    expect(screen.queryByTestId('zone-t-2')).toBeNull();
    await pickTable('T1');
    fireEvent.click(screen.getByRole('button', { name: 'Remove the box around T1' }));
    fireEvent.click(screen.getByTestId('camera-zones-save'));
    await waitFor(() => expect(sentAs(sent, 'SetVenueSmartTableZones')).toEqual([{ id: 'cam-1', zones: [] }]));
  });

  it('saves how long a table waits, and holds Save while a time is out of range', async () => {
    const sent: SentOperation[] = [];
    mount({ ...answers(), SetVenueSmartTableZones: m({ setVenueTableZones: zonesCamera() }) }, sent);
    const open = await screen.findByRole('button', { name: 'Change waiting times' });
    expect(screen.queryByTestId('camera-zones-waits')).toBeNull();
    fireEvent.click(open);
    const occupied = await screen.findByLabelText(/Mark taken after/);
    expect(occupied).toHaveValue('30');
    fireEvent.change(occupied, { target: { value: '4' } });
    expect(await screen.findByText('Use 5 to 600 seconds')).toBeInTheDocument();
    expect(screen.getByTestId('camera-zones-save')).toBeDisabled();
    fireEvent.change(occupied, { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/Mark free after/), { target: { value: '1800' } });
    expect(screen.getByTestId('camera-zones-save')).toBeEnabled();
    fireEvent.click(screen.getByTestId('camera-zones-save'));
    expect(await screen.findByTestId('camera-zones-saved')).toBeInTheDocument();
    expect(sentAs(sent, 'SetVenueSmartTableZones')).toEqual([{ id: 'cam-1', zones: [{ table_id: 't-1', polygon: zone.polygon, occupied_after_sec: 20, vacant_after_sec: 1800 }] }]);
  });

  it('drops a wrong time with its box, or when another table is picked', async () => {
    mount(answers());
    fireEvent.click(await screen.findByTestId('camera-zones-change-waits'));
    const wrong = async () => fireEvent.change(await screen.findByLabelText(/Mark taken after/), { target: { value: '' } });
    await wrong();
    expect(screen.getByTestId('camera-zones-save')).toBeDisabled();
    await pickTable('T2');
    expect(screen.queryByTestId('camera-zones-waits')).toBeNull();
    expect(screen.getByTestId('camera-zones-save')).toBeEnabled();
    await pickTable('T1');
    await wrong();
    fireEvent.click(screen.getByTestId('camera-zones-remove'));
    expect(screen.getByTestId('camera-zones-save')).toBeEnabled();
  });

  it('says why the zones did not save', async () => {
    mount({ ...answers(), SetVenueSmartTableZones: serverError('BAD_USER_INPUT', 'Zones overlap') });
    fireEvent.click(await screen.findByTestId('camera-zones-save'));
    expect(await screen.findByTestId('camera-zones-error')).toHaveTextContent('Zones overlap');
  });
});
