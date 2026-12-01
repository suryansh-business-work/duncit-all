import sharp from 'sharp';
import { ToolMediaResult } from '../../execute/media';
import { SCREENSHOT_INTRO, simulatorScreenshotTool } from '../../tools/simulator/screenshot.tool';
import type { ToolContext } from '../../tools/tool.types';

const SESSION = 'a'.repeat(24);

const contextAnswering = (answer: unknown) => ({ execute: jest.fn().mockResolvedValue(answer) }) as unknown as ToolContext & { execute: jest.Mock };

const jpeg = () => sharp({ create: { width: 40, height: 60, channels: 3, background: { r: 200, g: 30, b: 30 } } }).jpeg().toBuffer();

describe('simulator_screenshot', () => {
  it('returns the picture as an image and the page as data, never as base64 text', async () => {
    const picture = `data:image/jpeg;base64,${(await jpeg()).toString('base64')}`;
    const live = { url: 'staging.mweb.duncit.com/pods', title: 'Pods', width: 393, height: 852, guard_ok: true };
    const context = contextAnswering({ data: { simulatorScreenshot: { data_url: picture }, simulatorLiveState: live } });
    const result = (await simulatorScreenshotTool.run(context, { session_id: SESSION })) as ToolMediaResult;
    expect(result).toBeInstanceOf(ToolMediaResult);
    expect(JSON.stringify(result.data)).toBe(JSON.stringify({ session_id: SESSION, page: live }));
    const [intro, image] = result.media.blocks;
    expect(intro).toEqual(expect.objectContaining({ type: 'text', text: SCREENSHOT_INTRO }));
    expect(image).toEqual(expect.objectContaining({ type: 'image', mimeType: 'image/jpeg' }));
    expect(context.execute).toHaveBeenCalledTimes(1);
    expect(context.execute.mock.calls[0][1]).toEqual({ session_id: SESSION });
  });

  it('passes on the refusal of the portal’s own read', async () => {
    const refusal = { message: 'You do not have permission to do this in the simulator.', extensions: { code: 'FORBIDDEN' } };
    const context = contextAnswering({ data: null, errors: [refusal] });
    await expect(simulatorScreenshotTool.run(context, { session_id: SESSION })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('refuses a session id that is not one', async () => {
    await expect(Promise.resolve().then(() => simulatorScreenshotTool.run(contextAnswering({}), { session_id: 'x' }))).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
  });
});
