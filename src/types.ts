export type AspectRatioMode = '3:4' | '1:1';

export type GutterMode = 'tight' | 'airy';

export type GridTabMode = 'all' | 'top9';

export type FocalPoint = 'top' | 'center' | 'bottom';

export interface FeedPost {
  id: string;
  imageUrl: string;
  blob?: Blob;
  isSample: boolean;
  focalPoint: FocalPoint;
  caption: string;
  fileName: string;
  createdAt: number;
}

export interface ProfileData {
  handle: string;
  displayName: string;
  category: string;
  bio: string;
  website: string;
  followersLabel: string;
  followingLabel: string;
  avatarUrl: string | null;
  avatarBlob?: Blob | null;
}

export interface StudioSettings {
  aspectRatio: AspectRatioMode;
  gutterSize: GutterMode;
}

export interface ProfileWorkspace {
  id: string;
  profile: ProfileData;
  posts: FeedPost[];
  settings: StudioSettings;
  activeShareId: string | null;
  hasUnsavedShareChanges: boolean;
  updatedAt: number;
}

export interface ToastMessage {
  id: string;
  text: string;
}
