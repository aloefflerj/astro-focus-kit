import type { WorkerRequest, WorkerResponse } from '@afk/shared/messages';

export const askWorker = (request: WorkerRequest): Promise<WorkerResponse> =>
  chrome.runtime.sendMessage(request);

export const openWebApp = (path: string) =>
  chrome.tabs.create({ url: `${import.meta.env.VITE_WEB_BASE_URL}${path}` });
