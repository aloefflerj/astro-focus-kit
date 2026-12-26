// Prints "true" if the extension changed since the version last submitted to the Chrome Web Store.
// GitHub records each run of the publishing job as a deployment, with the commit it used. Comparing
// with the previous push instead would miss changes whose own run failed or was cancelled.
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PATHS = ['extension', 'shared', 'package-lock.json'];

export async function extensionChanged({
  listDeployments,
  listStates,
  changedSince,
}) {
  for (const { id, sha } of await listDeployments()) {
    const states = await listStates(id);
    if (states.includes('success')) return changedSince(sha);
  }
  return true;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { GITHUB_REPOSITORY: repo } = process.env;
  const api = (path) =>
    JSON.parse(
      execFileSync('gh', ['api', `repos/${repo}/deployments${path}`], {
        encoding: 'utf8',
      })
    );

  const changed = await extensionChanged({
    listDeployments: async () =>
      api('?environment=chrome-web-store&per_page=100'),
    listStates: async (id) => api(`/${id}/statuses`).map(({ state }) => state),
    // Any exit code but 0 counts as changed, also when the commit is gone after a force push
    changedSince: async (sha) =>
      spawnSync('git', ['diff', '--quiet', sha, 'HEAD', '--', ...PATHS])
        .status !== 0,
  });
  console.log(changed);
}
