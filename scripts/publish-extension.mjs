// Uploads a zip to the Chrome Web Store and submits it for review.
// Usage: CWS_TOKEN=… CWS_PUBLISHER_ID=… CWS_ITEM_ID=… node publish-extension.mjs extension.zip
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const API = 'https://chromewebstore.googleapis.com';
const POLL_MS = 5000;
const MAX_POLLS = 60;

// Google's reference uses both names
const isUploading = (state) =>
  state === 'IN_PROGRESS' || state === 'UPLOAD_IN_PROGRESS';

export async function publishExtension({
  fetch,
  token,
  publisherId,
  itemId,
  zip,
  sleep,
}) {
  const item = `publishers/${publisherId}/items/${itemId}`;

  const call = async (method, path, body) => {
    const headers = { Authorization: `Bearer ${token}` };
    const response = await fetch(`${API}/${path}`, { method, headers, body });
    const text = await response.text();
    if (!response.ok)
      throw new Error(`${path} answered ${response.status}: ${text}`);
    return JSON.parse(text);
  };

  let result = await call('POST', `upload/v2/${item}:upload`, zip);
  let state = result.uploadState;
  for (let polls = 0; isUploading(state); polls++) {
    if (polls === MAX_POLLS)
      throw new Error('The upload was not processed within 5 minutes');
    await sleep(POLL_MS);
    result = await call('GET', `v2/${item}:fetchStatus`);
    state = result.lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED')
    throw new Error(`Upload failed: ${JSON.stringify(result)}`);

  const published = await call('POST', `v2/${item}:publish`);
  return { state: published.state };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const {
    CWS_TOKEN: token,
    CWS_PUBLISHER_ID: publisherId,
    CWS_ITEM_ID: itemId,
  } = process.env;
  const zip = await readFile(process.argv[2]);
  const { state } = await publishExtension({
    fetch,
    token,
    publisherId,
    itemId,
    zip,
    sleep: delay,
  });
  console.log(`Submitted to the Chrome Web Store: ${state}`);
}
