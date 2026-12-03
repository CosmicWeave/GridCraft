import {
  FeedPost,
  FocalPoint,
  ProfileData,
  ProfileWorkspace,
  StudioSettings,
} from '../types';
import {
  createDefaultWorkspace,
  createSamplePosts,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
} from './sampleFeed';
import { resolveSampleUrl } from './sampleAssets';

const DB_NAME = 'gridcraft_studio_db';
const DB_VERSION = 1;
const STORE_STATE = 'studio_state';
const STORE_BLOBS = 'media_blobs';

const WORKSPACES_KEY = 'workspaces_v2';
const LEGACY_AVATAR_BLOB_KEY = '__profile_avatar__';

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
  avatarBlobKey?: string;
}

interface StoredWorkspaceMeta {
  id: string;
  profile: StoredProfileMeta;
  posts: StoredPostMeta[];
  settings: StudioSettings;
  activeShareId: string | null;
  hasUnsavedShareChanges: boolean;
  updatedAt: number;
}

interface StoredWorkspacesEnvelope {
  activeWorkspaceId: string;
  workspaces: StoredWorkspaceMeta[];
}

function getAvatarBlobKey(workspaceId: string): string {
  return `avatar__${workspaceId}`;
}

function getPostBlobKey(workspaceId: string, postId: string): string {
  return `post__${workspaceId}__${postId}`;
}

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

function hydratePosts(
  storedPosts: StoredPostMeta[],
  blobs: Map<string, Blob>,
  workspaceId: string,
  allowLegacyKeyFallback: boolean
): FeedPost[] {
  return storedPosts
    .map((meta): FeedPost | null => {
      if (meta.isSample && meta.sampleUrl) {
        return {
          id: meta.id,
          imageUrl: resolveSampleUrl(meta.sampleUrl),
          isSample: true,
          focalPoint: meta.focalPoint ?? 'center',
          caption: meta.caption ?? '',
          fileName: meta.fileName ?? 'image.jpg',
          createdAt: meta.createdAt ?? Date.now(),
        };
      }
      const scopedBlob = blobs.get(getPostBlobKey(workspaceId, meta.id));
      const blob = scopedBlob ?? (allowLegacyKeyFallback ? blobs.get(meta.id) : undefined);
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
}

export interface LoadedWorkspacesState {
  activeWorkspaceId: string;
  workspaces: ProfileWorkspace[];
  storageAvailable: boolean;
}

export async function loadWorkspacesState(): Promise<LoadedWorkspacesState> {
  try {
    const db = await openDatabase();
    const [envelope, legacyPosts, legacyProfile, legacySettings, blobs] = await Promise.all([
      idbGet<StoredWorkspacesEnvelope>(db, STORE_STATE, WORKSPACES_KEY),
      idbGet<StoredPostMeta[]>(db, STORE_STATE, 'posts'),
      idbGet<StoredProfileMeta>(db, STORE_STATE, 'profile'),
      idbGet<StudioSettings>(db, STORE_STATE, 'settings'),
      idbGetAllBlobs(db),
    ]);

    if (envelope && Array.isArray(envelope.workspaces) && envelope.workspaces.length > 0) {
      const workspaces: ProfileWorkspace[] = envelope.workspaces.map((meta) => {
        const avatarKey = meta.profile.avatarBlobKey ?? getAvatarBlobKey(meta.id);
        const avatarBlob = meta.profile.hasAvatarBlob
          ? blobs.get(avatarKey) ?? null
          : null;

        const profile: ProfileData = {
          handle: meta.profile.handle,
          displayName: meta.profile.displayName,
          category: meta.profile.category,
          bio: meta.profile.bio,
          website: meta.profile.website,
          followersLabel: meta.profile.followersLabel,
          followingLabel: meta.profile.followingLabel,
          avatarBlob,
          avatarUrl: avatarBlob ? URL.createObjectURL(avatarBlob) : null,
        };

        return {
          id: meta.id,
          profile,
          posts: hydratePosts(meta.posts ?? [], blobs, meta.id, false),
          settings: meta.settings ?? { ...DEFAULT_SETTINGS },
          activeShareId: meta.activeShareId ?? null,
          hasUnsavedShareChanges: Boolean(meta.hasUnsavedShareChanges),
          updatedAt: meta.updatedAt ?? Date.now(),
        };
      });

      const activeExists = workspaces.some((w) => w.id === envelope.activeWorkspaceId);
      const activeWorkspaceId = activeExists ? envelope.activeWorkspaceId : workspaces[0].id;
      db.close();
      return { activeWorkspaceId, workspaces, storageAvailable: true };
    }

    // Migrate legacy single-profile v1 data if present
    if (legacyPosts !== undefined || legacyProfile !== undefined) {
      const migratedId = 'profile-default';
      const posts = legacyPosts
        ? hydratePosts(legacyPosts, blobs, migratedId, true)
        : createSamplePosts();

      let profile: ProfileData = { ...DEFAULT_PROFILE };
      if (legacyProfile) {
        const avatarBlob = legacyProfile.hasAvatarBlob
          ? blobs.get(LEGACY_AVATAR_BLOB_KEY) ?? null
          : null;
        profile = {
          handle: legacyProfile.handle,
          displayName: legacyProfile.displayName,
          category: legacyProfile.category,
          bio: legacyProfile.bio,
          website: legacyProfile.website,
          followersLabel: legacyProfile.followersLabel,
          followingLabel: legacyProfile.followingLabel,
          avatarBlob,
          avatarUrl: avatarBlob ? URL.createObjectURL(avatarBlob) : null,
        };
      }

      const migrated: ProfileWorkspace = {
        id: migratedId,
        profile,
        posts,
        settings: legacySettings ?? { ...DEFAULT_SETTINGS },
        activeShareId: null,
        hasUnsavedShareChanges: false,
        updatedAt: Date.now(),
      };

      db.close();
      await saveWorkspacesState(migratedId, [migrated]);
      return {
        activeWorkspaceId: migratedId,
        workspaces: [migrated],
        storageAvailable: true,
      };
    }

    // Fresh first launch
    const initial = createDefaultWorkspace('profile-default');
    db.close();
    await saveWorkspacesState(initial.id, [initial]);
    return {
      activeWorkspaceId: initial.id,
      workspaces: [initial],
      storageAvailable: true,
    };
  } catch {
    const fallback = createDefaultWorkspace('profile-default');
    return {
      activeWorkspaceId: fallback.id,
      workspaces: [fallback],
      storageAvailable: false,
    };
  }
}

export async function saveWorkspacesState(
  activeWorkspaceId: string,
  workspaces: ProfileWorkspace[]
): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STATE, STORE_BLOBS], 'readwrite');
    const stateStore = tx.objectStore(STORE_STATE);
    const blobStore = tx.objectStore(STORE_BLOBS);

    const activeBlobKeys = new Set<string>();

    const storedWorkspaces: StoredWorkspaceMeta[] = workspaces.map((ws) => {
      const avatarKey = getAvatarBlobKey(ws.id);
      if (ws.profile.avatarBlob) {
        blobStore.put(ws.profile.avatarBlob, avatarKey);
        activeBlobKeys.add(avatarKey);
      }

      const postsMeta: StoredPostMeta[] = ws.posts.map((post) => {
        if (!post.isSample && post.blob) {
          const postKey = getPostBlobKey(ws.id, post.id);
          blobStore.put(post.blob, postKey);
          activeBlobKeys.add(postKey);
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

      return {
        id: ws.id,
        profile: {
          handle: ws.profile.handle,
          displayName: ws.profile.displayName,
          category: ws.profile.category,
          bio: ws.profile.bio,
          website: ws.profile.website,
          followersLabel: ws.profile.followersLabel,
          followingLabel: ws.profile.followingLabel,
          hasAvatarBlob: Boolean(ws.profile.avatarBlob),
          avatarBlobKey: avatarKey,
        },
        posts: postsMeta,
        settings: ws.settings,
        activeShareId: ws.activeShareId,
        hasUnsavedShareChanges: ws.hasUnsavedShareChanges,
        updatedAt: ws.updatedAt,
      };
    });

    const envelope: StoredWorkspacesEnvelope = {
      activeWorkspaceId,
      workspaces: storedWorkspaces,
    };

    stateStore.put(envelope, WORKSPACES_KEY);

    // Clean up orphaned blobs no longer referenced by any saved profile workspace
    const cursorReq = blobStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const key = String(cursor.key);
        if (!activeBlobKeys.has(key)) {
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
