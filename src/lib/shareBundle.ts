import { FeedPost, FocalPoint, ProfileData, StudioSettings } from '../types';
import { canonicalSamplePath, resolveSampleUrl } from './sampleAssets';

export const cloudSharingEnabled = import.meta.env.VITE_CLOUD_SHARING_ENABLED !== 'false';

export interface SerializedPost {
  id: string;
  imageDataUrl: string;
  isSample: boolean;
  focalPoint: FocalPoint;
  caption: string;
  fileName: string;
  createdAt: number;
}

export interface SerializedProfile {
  handle: string;
  displayName: string;
  category: string;
  bio: string;
  website: string;
  followersLabel: string;
  followingLabel: string;
  avatarDataUrl: string | null;
}

export interface SharedGridPayload {
  id?: string;
  version: 1;
  updatedAt?: number;
  profile: SerializedProfile;
  settings: StudioSettings;
  posts: SerializedPost[];
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_SAMPLE_PATH_RE = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i;
const MAX_DIMENSION = 1440;
const MAX_TARGET_BYTES = 900_000;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(blob);
  });
}

async function optimizeBlobToDataUrl(blob: Blob): Promise<string> {
  const rawDataUrl = await readBlobAsDataUrl(blob);

  // Keep small raster files directly when they fit safely
  if (blob.size <= MAX_TARGET_BYTES && SAFE_DATA_IMAGE_RE.test(rawDataUrl)) {
    return rawDataUrl;
  }

  // Re-encode oversized images or non-raster formats (e.g., SVG) onto a canvas
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(blob);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image'));
    };
    image.src = objectUrl;
  });

  const width = img.naturalWidth || 1080;
  const height = img.naturalHeight || 1080;
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  if (blob.type === 'image/png' && blob.size <= 1_800_000) {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= 2_400_000) {
      return pngUrl;
    }
  }

  let quality = 0.88;
  let jpegUrl = canvas.toDataURL('image/jpeg', quality);
  while (jpegUrl.length > 1_800_000 && quality > 0.52) {
    quality -= 0.1;
    jpegUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return jpegUrl;
}

async function fetchImageUrlAsBlob(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to read image asset');
  }
  return res.blob();
}

function dataUrlToBlob(dataUrl: string): Blob {
  if (!SAFE_DATA_IMAGE_RE.test(dataUrl)) {
    throw new Error('Unsupported image data URL');
  }
  const commaIdx = dataUrl.indexOf(',');
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:(image\/[a-z0-9+.-]+);base64$/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function serializeStudioBundle(
  posts: FeedPost[],
  profile: ProfileData,
  settings: StudioSettings
): Promise<SharedGridPayload> {
  let avatarDataUrl: string | null = null;
  if (profile.avatarBlob) {
    avatarDataUrl = await optimizeBlobToDataUrl(profile.avatarBlob);
  } else if (profile.avatarUrl && profile.avatarUrl.startsWith('blob:')) {
    const blob = await fetchImageUrlAsBlob(profile.avatarUrl);
    avatarDataUrl = await optimizeBlobToDataUrl(blob);
  }

  const serializedPosts: SerializedPost[] = [];
  for (const post of posts) {
    let imageDataUrl: string;
    const samplePath = post.isSample ? canonicalSamplePath(post.imageUrl) : null;
    if (samplePath) {
      imageDataUrl = samplePath;
    } else if (post.blob) {
      imageDataUrl = await optimizeBlobToDataUrl(post.blob);
    } else {
      const blob = await fetchImageUrlAsBlob(post.imageUrl);
      imageDataUrl = await optimizeBlobToDataUrl(blob);
    }

    serializedPosts.push({
      id: post.id,
      imageDataUrl,
      isSample: post.isSample && SAFE_SAMPLE_PATH_RE.test(imageDataUrl),
      focalPoint: post.focalPoint,
      caption: post.caption,
      fileName: post.fileName,
      createdAt: post.createdAt,
    });
  }

  return {
    version: 1,
    updatedAt: Date.now(),
    profile: {
      handle: profile.handle,
      displayName: profile.displayName,
      category: profile.category,
      bio: profile.bio,
      website: profile.website,
      followersLabel: profile.followersLabel,
      followingLabel: profile.followingLabel,
      avatarDataUrl,
    },
    settings: {
      aspectRatio: settings.aspectRatio,
      gutterSize: settings.gutterSize,
    },
    posts: serializedPosts,
  };
}

export function deserializeStudioBundle(bundle: SharedGridPayload): {
  posts: FeedPost[];
  profile: ProfileData;
  settings: StudioSettings;
} {
  if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.posts)) {
    throw new Error('Invalid Gridcraft project data.');
  }

  let avatarBlob: Blob | null = null;
  let avatarUrl: string | null = null;
  if (bundle.profile?.avatarDataUrl) {
    avatarBlob = dataUrlToBlob(bundle.profile.avatarDataUrl);
    avatarUrl = URL.createObjectURL(avatarBlob);
  }

  const profile: ProfileData = {
    handle: String(bundle.profile?.handle || 'atelier.nord'),
    displayName: String(bundle.profile?.displayName || 'Atelier Nord'),
    category: String(bundle.profile?.category || ''),
    bio: String(bundle.profile?.bio || ''),
    website: String(bundle.profile?.website || ''),
    followersLabel: String(bundle.profile?.followersLabel || '0'),
    followingLabel: String(bundle.profile?.followingLabel || '0'),
    avatarBlob,
    avatarUrl,
  };

  const settings: StudioSettings = {
    aspectRatio: bundle.settings?.aspectRatio === '1:1' ? '1:1' : '3:4',
    gutterSize: bundle.settings?.gutterSize === 'airy' ? 'airy' : 'tight',
  };

  const posts: FeedPost[] = bundle.posts.map((item, index) => {
    const focal: FocalPoint =
      item.focalPoint === 'top' || item.focalPoint === 'bottom' ? item.focalPoint : 'center';

    if (item.isSample && SAFE_SAMPLE_PATH_RE.test(item.imageDataUrl)) {
      return {
        id: String(item.id || `sample-${index}`),
        imageUrl: resolveSampleUrl(item.imageDataUrl),
        isSample: true,
        focalPoint: focal,
        caption: String(item.caption || ''),
        fileName: String(item.fileName || `sample-${index + 1}.jpg`),
        createdAt: Number(item.createdAt) || Date.now() - index * 1000,
      };
    }

    const blob = dataUrlToBlob(item.imageDataUrl);
    return {
      id: `post-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      imageUrl: URL.createObjectURL(blob),
      blob,
      isSample: false,
      focalPoint: focal,
      caption: String(item.caption || ''),
      fileName: String(item.fileName || `image-${index + 1}.jpg`),
      createdAt: Number(item.createdAt) || Date.now() - index * 1000,
    };
  });

  return { posts, profile, settings };
}

export async function publishSharedGrid(
  payload: SharedGridPayload
): Promise<{ id: string; updatedAt: number }> {
  if (!cloudSharingEnabled) throw new Error('Cloud sharing is unavailable on this site.');
  const res = await fetch('/api/grids', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { id?: string; updatedAt?: number; error?: string };
  if (!res.ok || !data.id) {
    throw new Error(data.error || 'Could not create share link.');
  }
  return { id: data.id, updatedAt: data.updatedAt ?? Date.now() };
}

export async function updateSharedGrid(
  gridId: string,
  payload: SharedGridPayload
): Promise<{ id: string; updatedAt: number }> {
  if (!cloudSharingEnabled) throw new Error('Cloud sharing is unavailable on this site.');
  const res = await fetch(`/api/grids/${encodeURIComponent(gridId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { id?: string; updatedAt?: number; error?: string };
  if (!res.ok || !data.id) {
    throw new Error(data.error || 'Could not update shared grid.');
  }
  return { id: data.id, updatedAt: data.updatedAt ?? Date.now() };
}

export async function fetchSharedGrid(gridId: string): Promise<SharedGridPayload> {
  if (!cloudSharingEnabled) throw new Error('Cloud sharing is unavailable on this site.');
  const res = await fetch(`/api/grids/${encodeURIComponent(gridId)}`);
  const data = (await res.json()) as SharedGridPayload & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Shared grid not found.');
  }
  return data;
}

export function isGridcraftProjectFile(file: File): boolean {
  return /\.gridcraft(\.json)?$/i.test(file.name);
}

export function downloadGridcraftFile(payload: SharedGridPayload, handle: string): void {
  const safeHandle = (handle || 'gridcraft')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const filename = `${safeHandle || 'feed'}.gridcraft.json`;

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function parseGridcraftFile(file: File): Promise<SharedGridPayload> {
  const text = await file.text();
  const parsed = JSON.parse(text) as SharedGridPayload;
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.posts)) {
    throw new Error('This file is not a valid Gridcraft project.');
  }
  return parsed;
}
