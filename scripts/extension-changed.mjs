// Prints "true" if the extension changed since the version last submitted to the Chrome Web Store.
// GitHub records each run of the publishing job as a deployment, with the commit it used. Comparing
// with the previous push instead would miss changes whose own run failed or was cancelled.
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// The extension doesn't load the last ones
const PATHS = [
  'extension',
  'shared/src',
  ':!shared/src/world.ts',
  ':!shared/src/visits.ts',
  ':!shared/src/calendar.ts',
  ':!shared/src/appointments.ts',
  ':!shared/src/notifications.ts',
  ':!shared/src/team.ts',
  ':!shared/src/study.ts',
  ':!shared/src/news.ts',
  ':!shared/src/tracks.ts',
  ':!shared/src/trackPlan.ts',
  ':!shared/src/__tests__',
];

/**
 * Whether a package that was there before is another one now. New ones are for
 * other workspaces: when the extension gets one, its own files change too.
 */
export function lockChanged(before, after) {
  return Object.entries(before.packages).some(
    ([path, { version }]) =>
      version && after.packages[path]?.version !== version
  );
}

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
    changedSince: async (sha) => {
      const { status } = spawnSync('git', [
        'diff',
        '--quiet',
        sha,
        'HEAD',
        '--',
        ...PATHS,
      ]);
      // Any exit code but 0 counts as changed, also when the commit is gone after a force push
      if (status !== 0) return true;
      const lockAt = (commit) =>
        JSON.parse(
          execFileSync('git', ['show', `${commit}:package-lock.json`], {
            encoding: 'utf8',
            maxBuffer: 64 * 1024 * 1024,
          })
        );
      return lockChanged(lockAt(sha), lockAt('HEAD'));
    },
  });
  console.log(changed);
}
