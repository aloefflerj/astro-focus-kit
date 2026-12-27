import { YOUTUBE_ORIGIN } from './src/youtube.ts';

export function createManifest(
  version: string,
  webBaseUrl: string
): chrome.runtime.ManifestV3 {
  // Match patterns without a port match every port
  const { protocol, hostname } = new URL(webBaseUrl);

  return {
    manifest_version: 3,
    name: 'Astro Focus Kit Extension',
    version,
    description:
      'Extension that blocks sites to help you to stop procrastination.',
    background: { service_worker: 'background.js', type: 'module' },
    action: {
      default_popup: 'src/popup/index.html',
      default_icon: 'icon-34.png',
    },
    icons: { '128': 'icon-128.png' },
    permissions: ['storage', 'tabs', 'alarms', 'identity', 'scripting'],
    // Asked for by the music switch in the popup
    optional_host_permissions: [YOUTUBE_ORIGIN],
    content_scripts: [
      {
        matches: [`${protocol}//${hostname}/*`],
        js: ['bridge.js'],
        run_at: 'document_start',
      },
    ],
  };
}
