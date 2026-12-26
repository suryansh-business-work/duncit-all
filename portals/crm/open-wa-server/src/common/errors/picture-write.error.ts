import { HttpException } from '@nestjs/common';
import { createLogger } from '../services/logger.service';
import { EnginePageError } from './engine-page.error';

const logger = createLogger('PictureWrite');

/**
 * Duncit PATCH (keep on re-vendor): what a picture route answers when the write failed. An HTTP error already says
 * what happened and passes through. Anything else was thrown inside the engine, which Nest would answer as a bare
 * "Internal server error": it stays a 500 and gains its reason (EnginePageError), and the full error is logged.
 */
export function pictureWriteError(sessionId: string, error: unknown): HttpException {
  if (error instanceof HttpException) return error;
  // The page can reject with a value that is no Error (an image that will not decode rejects with its load event).
  const raw = error instanceof Error ? error : new Error('the image could not be read', { cause: error });
  logger.error('A picture write failed inside the engine', raw.stack ?? raw.message, { sessionId });
  return new EnginePageError({ name: raw.name, message: raw.message.split('\n', 1)[0] }, raw);
}
