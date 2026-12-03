import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

process.env.VITE_CLOUD_SHARING_ENABLED = 'false';
const vite = await createServer({
  configFile: false,
  base: '/GridCraft/',
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const assets = await vite.ssrLoadModule('/src/lib/sampleAssets.ts');
const samples = await vite.ssrLoadModule('/src/lib/sampleFeed.ts');
const sharing = await vite.ssrLoadModule('/src/lib/shareBundle.ts');
const { ShareModal } = await vite.ssrLoadModule('/src/components/ShareModal.tsx');
const { StudioRail } = await vite.ssrLoadModule('/src/components/StudioRail.tsx');

test('sample images use the Pages base and survive portable file round trips', async () => {
  const posts = samples.createSamplePosts();
  assert.equal(posts.length, 6);
  for (const post of posts) {
    assert.match(post.imageUrl, /^\/GridCraft\/src\/assets\/images\//);
    assert.ok(existsSync(`.${post.imageUrl.replace('/GridCraft', '')}`), post.imageUrl);
    const legacy = post.imageUrl.replace('/GridCraft', '');
    assert.equal(assets.resolveSampleUrl(legacy), post.imageUrl);
    assert.equal(assets.resolveSampleUrl(post.imageUrl), post.imageUrl);
  }
  assert.equal(assets.resolveSampleUrl('https://example.com/image.jpg'), 'https://example.com/image.jpg');
  const bundle = await sharing.serializeStudioBundle(posts, samples.DEFAULT_PROFILE, samples.DEFAULT_SETTINGS);
  assert.ok(bundle.posts.every((post) => post.isSample && post.imageDataUrl.startsWith('/src/assets/images/')));
  const restored = sharing.deserializeStudioBundle(bundle);
  assert.deepEqual(restored.posts.map((post) => post.imageUrl), posts.map((post) => post.imageUrl));
});

test('Pages disables cloud sharing without disabling file transfer', async () => {
  assert.equal(sharing.cloudSharingEnabled, false);
  await assert.rejects(sharing.fetchSharedGrid('grid123'), /Cloud sharing is unavailable/);
  await assert.rejects(sharing.publishSharedGrid({}), /Cloud sharing is unavailable/);
  await assert.rejects(sharing.updateSharedGrid('grid123', {}), /Cloud sharing is unavailable/);

  const modal = renderToStaticMarkup(React.createElement(ShareModal, {
    isOpen: true,
    postCount: 6,
    cloudSharingEnabled: false,
    activeShareId: null,
    hasUnsavedShareChanges: false,
    isBusy: false,
    errorMessage: null,
  }));
  assert.match(modal, /Cloud sharing is unavailable/);
  assert.match(modal, /Export File/);
  assert.match(modal, /Import File/);
  assert.doesNotMatch(modal, /Create &amp; Copy Share Link/);

  const rail = renderToStaticMarkup(React.createElement(StudioRail, {
    postCount: 6,
    aspectRatio: '3:4',
    gutterSize: 'tight',
    canUndo: false,
    cloudSharingEnabled: false,
    activeShareId: 'grid123',
    hasUnsavedShareChanges: true,
    isSharingBusy: false,
    workspaces: [],
    activeWorkspaceId: 'profile-default',
  }));
  assert.match(rail, /Export or Import File/);
  assert.doesNotMatch(rail, /Save Changes to Shared Link|Copy Link|Unsynced edits/);
});

test('server deployments retain root-based images and cloud sharing', async () => {
  process.env.VITE_CLOUD_SHARING_ENABLED = 'true';
  const server = await createServer({
    configFile: false,
    base: '/',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const originalFetch = globalThis.fetch;
  try {
    const serverSamples = await server.ssrLoadModule('/src/lib/sampleFeed.ts');
    const serverSharing = await server.ssrLoadModule('/src/lib/shareBundle.ts');
    assert.ok(serverSamples.createSamplePosts().every((post) => post.imageUrl.startsWith('/src/assets/images/')));
    assert.equal(serverSharing.cloudSharingEnabled, true);
    globalThis.fetch = async (url) => {
      assert.equal(url, '/api/grids');
      return { ok: true, json: async () => ({ id: 'grid123', updatedAt: 1 }) };
    };
    assert.deepEqual(await serverSharing.publishSharedGrid({}), { id: 'grid123', updatedAt: 1 });
  } finally {
    globalThis.fetch = originalFetch;
    process.env.VITE_CLOUD_SHARING_ENABLED = 'false';
    await server.close();
  }
});
