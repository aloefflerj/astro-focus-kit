export function createManifest(version: string): chrome.runtime.ManifestV3 {
  return {
    manifest_version: 3,
    name: 'Astro Focus Kit Extension',
    version,
    description:
      'Extension that blocks sites to help you to stop procrastination.',
    background: { service_worker: 'background.js', type: 'module' },
    action: {
      default_popup: 'src/pages/popup/index.html',
      default_icon: 'icon-34.png',
    },
    icons: { '128': 'icon-128.png' },
    permissions: ['storage', 'tabs'],
  };
}
