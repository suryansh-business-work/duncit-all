import { ApiError } from '@/utils/errors';

/** What the server's /upload route answers. */
export interface UploadAnswer {
  url?: string;
}

function parse(text: string): UploadAnswer {
  try {
    return JSON.parse(text) as UploadAnswer;
  } catch {
    // Not JSON: the caller finds no URL in it and says so.
    return {};
  }
}

/** Whole percent; a body built from a file can report more sent than its total. */
const percentOf = (loaded: number, total: number): number =>
  Math.min(100, Math.max(0, Math.round((loaded / total) * 100)));

/** POST a form over XMLHttpRequest: unlike fetch it says how much of it has gone. */
export function postWithProgress(
  url: string,
  form: FormData,
  onProgress: (percent: number) => void,
): Promise<UploadAnswer> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable && total > 0) onProgress(percentOf(loaded, total));
    };
    request.onload = () => {
      const { status, responseText } = request;
      if (status >= 200 && status < 300) resolve(parse(responseText));
      else reject(new ApiError(`Upload failed (HTTP ${status})`, status));
    };
    request.onerror = () =>
      reject(new ApiError('Network error. Check your connection and try again.'));
    request.send(form);
  });
}
