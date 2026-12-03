import { FeedPost, FocalPoint, ProfileData, StudioSettings } from '../types';
import { createSamplePosts, DEFAULT_PROFILE, DEFAULT_SETTINGS } from './sampleFeed';

const DB_NAME = 'gridcraft_studio_db';
const DB_VERSION = 1;
const STORE_STATE = 'studio_state';
const STORE_BLOBS = 'media_blobs';

interface StoredPostMeta {
  id: string;
  sampleUrl?: string;
  isSample: boolean;
  focalPoint: FocalPoint;
  caption: string;
  fileName: string;
  createdAt: number;
}

interface StoredProfileMeta {
  handle: string;
  displayName: string;
  category: string;
  bio: string;
  website: string;
  followersLabel: string;
  followingLabel: string;
  hasAvatarBlob: boolean;
}

const AVATAR_BLOB_KEY = '__profile_avatar__';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, storeName: string, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbGetAllBlobs(db: IDBDatabase): Promise<Map<string, Blob>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);
    const map = new Map<string, Blob>();
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (cursor.value instanceof Blob) {
          map.set(String(cursor.key), cursor.value);
        }
        cursor.continue();
      } else {
        resolve(map);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

export interface LoadedStudioState {
  posts: FeedPost[];
  profile: ProfileData;
  settings: StudioSettings;
  storageAvailable: boolean;
}

export async function loadStudioState(): Promise<LoadedStudioState> {
  try {
    const db = await openDatabase();
    const [storedPosts, storedProfile, storedSettings, blobs] = await Promise.all([
      idbGet<StoredPostMeta[]>(db, STORE_STATE, 'posts'),
      idbGet<StoredProfileMeta>(db, STORE_STATE, 'profile'),
      idbGet<StudioSettings>(db, STORE_STATE, 'settings'),
      idbGetAllBlobs(db),
    ]);

    let posts: FeedPost[];
    if (storedPosts !== undefined) {
      posts = storedPosts
        .map((meta): FeedPost | null => {
          if (meta.isSample && meta.sampleUrl) {
            return {
              id: meta.id,
              imageUrl: meta.sampleUrl.startsWith('/src/assets/')
                ? `${import.meta.env.BASE_URL}${meta.sampleUrl.slice(1)}`
                : meta.sampleUrl,
              isSample: true,
              focalPoint: meta.focalPoint ?? 'center',
              caption: meta.caption ?? '',
              fileName: meta.fileName ?? 'image.jpg',
              createdAt: meta.createdAt ?? Date.now(),
            };
          }
          const blob = blobs.get(meta.id);
          if (!blob) return null;
          return {
            id: meta.id,
            imageUrl: URL.createObjectURL(blob),
            blob,
            isSample: false,
            focalPoint: meta.focalPoint ?? 'center',
            caption: meta.caption ?? '',
            fileName: meta.fileName ?? 'upload.jpg',
            createdAt: meta.createdAt ?? Date.now(),
          };
        })
        .filter((item): item is FeedPost => item !== null);
    } else {
      posts = createSamplePosts();
      await savePostsState(posts);
    }

    let profile: ProfileData = { ...DEFAULT_PROFILE };
    if (storedProfile) {
      const avatarBlob = storedProfile.hasAvatarBlob ? blobs.get(AVATAR_BLOB_KEY) ?? null : null;
      profile = {
        handle: storedProfile.handle,
        displayName: storedProfile.displayName,
        category: storedProfile.category,
        bio: storedProfile.bio,
        website: storedProfile.website,
        followersLabel: storedProfile.followersLabel,
        followingLabel: storedProfile.followingLabel,
        avatarBlob,
        avatarUrl: avatarBlob ? URL.createObjectURL(avatarBlob) : null,
      };
    }

    const settings: StudioSettings = storedSettings ?? { ...DEFAULT_SETTINGS };

    db.close();
    return { posts, profile, settings, storageAvailable: true };
  } catch {
    return {
      posts: createSamplePosts(),
      profile: { ...DEFAULT_PROFILE },
      settings: { ...DEFAULT_SETTINGS },
      storageAvailable: false,
    };
  }
}

export async function savePostsState(posts: FeedPost[]): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STATE, STORE_BLOBS], 'readwrite');
    const stateStore = tx.objectStore(STORE_STATE);
    const blobStore = tx.objectStore(STORE_BLOBS);

    const metas: StoredPostMeta[] = posts.map((post) => {
      if (!post.isSample && post.blob) {
        blobStore.put(post.blob, post.id);
      }
      return {
        id: post.id,
        sampleUrl: post.isSample ? post.imageUrl : undefined,
        isSample: post.isSample,
        focalPoint: post.focalPoint,
        caption: post.caption,
        fileName: post.fileName,
        createdAt: post.createdAt,
      };
    });

    stateStore.put(metas, 'posts');

    // Clean up orphaned post blobs while preserving avatar blob
    const activeIds = new Set(posts.map((p) => p.id));
    const cursorReq = blobStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const key = String(cursor.key);
        if (key !== AVATAR_BLOB_KEY && !activeIds.has(key)) {
          cursor.delete();
        }
        cursor.continue();
      }
    };

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op when IndexedDB is restricted
  }
}

export async function saveProfileState(profile: ProfileData): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STATE, STORE_BLOBS], 'readwrite');
    const stateStore = tx.objectStore(STORE_STATE);
    const blobStore = tx.objectStore(STORE_BLOBS);

    if (profile.avatarBlob) {
      blobStore.put(profile.avatarBlob, AVATAR_BLOB_KEY);
    } else {
      blobStore.delete(AVATAR_BLOB_KEY);
    }

    const meta: StoredProfileMeta = {
      handle: profile.handle,
      displayName: profile.displayName,
      category: profile.category,
      bio: profile.bio,
      website: profile.website,
      followersLabel: profile.followersLabel,
      followingLabel: profile.followingLabel,
      hasAvatarBlob: Boolean(profile.avatarBlob),
    };

    stateStore.put(meta, 'profile');

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op when IndexedDB is restricted
  }
}

export async function saveSettingsState(settings: StudioSettings): Promise<void> {
  try {
    const db = await openDatabase();
    await idbPut(db, STORE_STATE, 'settings', settings);
    db.close();
  } catch {
    // Graceful no-op when IndexedDB is restricted
  }
}
