import { FeedPost, ProfileData, ProfileWorkspace, StudioSettings } from '../types';
import { resolveSampleUrl } from './sampleAssets';

export const DEFAULT_PROFILE: ProfileData = {
  handle: 'atelier.nord',
  displayName: 'Atelier Nord',
  category: 'Design Studio',
  bio: 'Objects, natural light, and spatial studies.\nCopenhagen · Milan',
  website: 'ateliernord.studio',
  followersLabel: '14.8K',
  followingLabel: '412',
  avatarUrl: null,
  avatarBlob: null,
};

export const DEFAULT_SETTINGS: StudioSettings = {
  aspectRatio: '3:4',
  gutterSize: 'tight',
};

export function createSamplePosts(): FeedPost[] {
  const now = Date.now();
  return [
    {
      id: `sample-ceramic-vessel-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_ceramic_vessel_1796212039609.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Alabaster vessel study on raw travertine, morning window light.',
      fileName: 'ceramic_vessel.jpg',
      createdAt: now - 1000,
    },
    {
      id: `sample-arch-staircase-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_arch_staircase_1796212038981.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Cast concrete spiral stair geometry at golden hour.',
      fileName: 'arch_staircase.jpg',
      createdAt: now - 2000,
    },
    {
      id: `sample-linen-editorial-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_linen_editorial_1796212039003.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Material tactility: unbleached linen, brass frames, oak table.',
      fileName: 'linen_editorial.jpg',
      createdAt: now - 3000,
    },
    {
      id: `sample-espresso-glass-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_espresso_glass_1796212041637.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Studio morning pause with brushed steel and 35mm film.',
      fileName: 'espresso_glass.jpg',
      createdAt: now - 4000,
    },
    {
      id: `sample-botanical-shadow-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_botanical_shadow_1796212041192.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Olive branch silhouette in smoked glass against lime plaster.',
      fileName: 'botanical_shadow.jpg',
      createdAt: now - 5000,
    },
    {
      id: `sample-studio-interior-${now}`,
      imageUrl: resolveSampleUrl('/src/assets/images/feed_studio_interior_1796212041225.jpg'),
      isSample: true,
      focalPoint: 'center',
      caption: 'Color swatches, plinths, and daylight in the studio.',
      fileName: 'studio_interior.jpg',
      createdAt: now - 6000,
    },
  ];
}

export function createDefaultWorkspace(id = 'profile-default'): ProfileWorkspace {
  return {
    id,
    profile: { ...DEFAULT_PROFILE },
    posts: createSamplePosts(),
    settings: { ...DEFAULT_SETTINGS },
    activeShareId: null,
    hasUnsavedShareChanges: false,
    updatedAt: Date.now(),
  };
}
