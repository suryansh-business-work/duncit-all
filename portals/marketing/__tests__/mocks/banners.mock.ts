import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  ADD_MEDIA_ASSET,
  DELETE_MEDIA_ASSET,
  MEDIA_ASSET,
  MEDIA_ASSETS_TABLE,
  UPDATE_MEDIA_ASSET,
  type AddMediaAssetInput,
  type MediaAsset,
  type MediaAssetKind,
  type UpdateMediaAssetInput,
} from '../../src/pages/media-library-page/queries';
import {
  CREATE_POD_BANNER,
  DELETE_POD_BANNER,
  POD_BANNER,
  POD_BANNER_TARGET,
  UPDATE_POD_BANNER,
  type PodBanner,
  type PodBannerTarget,
  type PodBannerTemplateInput,
  type PodBannerTemplateUpdate,
} from '../../src/pages/banners-page/queries';

/** Fixtures and Apollo mocks for Banners and the Media Library, shaped like the server's podBanner / mediaAsset schemas. */

export const makeAsset = (over: Partial<MediaAsset> = {}): MediaAsset => ({
  id: 'a1',
  name: 'Duncit logo',
  kind: 'LOGO',
  url: 'https://ik.imagekit.io/duncit/logo.png',
  thumbnail_url: 'https://ik.imagekit.io/duncit/logo.png?tr=w-320',
  mime: 'image/png',
  width: 512,
  height: 256,
  size_bytes: 2048,
  tags: ['brand', 'white'],
  source: 'UPLOAD',
  source_url: '',
  folder_id: null,
  storage: 'IMAGEKIT',
  created_by_name: 'Asha',
  created_at: '2026-11-20T10:00:00.000Z',
  ...over,
});

const typedAsset = (asset: MediaAsset) => ({ __typename: 'MediaAsset', ...asset });

export const pickerVariables = (kind: MediaAssetKind, pageSize = 24, search: string | null = null) => ({
  query: { search, page: 1, page_size: pageSize, sort_by: 'created_at', sort_dir: 'desc', filters: [{ field: 'kind', op: 'eq', value: kind, values: null }] },
});

export const pickerMock = (kind: MediaAssetKind, rows: MediaAsset[], total = rows.length, pageSize = 24, search: string | null = null): MockedResponse => ({
  request: { query: MEDIA_ASSETS_TABLE, variables: pickerVariables(kind, pageSize, search) },
  result: { data: { mediaAssetsTable: { __typename: 'MediaAssetTablePage', rows: rows.map(typedAsset), total, page: 1, page_size: pageSize } } },
});

export const assetMock = (asset: MediaAsset): MockedResponse => ({
  request: { query: MEDIA_ASSET, variables: { id: asset.id } },
  result: { data: { mediaAsset: { __typename: 'MediaAsset', id: asset.id, name: asset.name, kind: asset.kind, thumbnail_url: asset.thumbnail_url } } },
});

export const assetErrorMock = (id: string): MockedResponse => ({
  request: { query: MEDIA_ASSET, variables: { id } },
  result: { errors: [new GraphQLError('Image not found')] },
});

/** What the dialog sends: filed at the top of the library and kept wherever fits, unless the test says otherwise. */
type AddInput = Omit<AddMediaAssetInput, 'folder_id' | 'storage'> & Partial<Pick<AddMediaAssetInput, 'folder_id' | 'storage'>>;
const fullAddInput = (input: AddInput): AddMediaAssetInput => ({ folder_id: null, storage: 'AUTO', ...input });

export const addAssetMock = (input: AddInput, saved: MediaAsset): MockedResponse => ({
  request: { query: ADD_MEDIA_ASSET, variables: { input: fullAddInput(input) } },
  result: { data: { addMediaAsset: typedAsset(saved) } },
});

export const addAssetErrorMock = (input: AddInput, message: string): MockedResponse => ({
  request: { query: ADD_MEDIA_ASSET, variables: { input: fullAddInput(input) } },
  result: { errors: [new GraphQLError(message)] },
});

export const updateAssetMock = (id: string, input: UpdateMediaAssetInput, saved: MediaAsset): MockedResponse => ({
  request: { query: UPDATE_MEDIA_ASSET, variables: { id, input } },
  result: { data: { updateMediaAsset: typedAsset(saved) } },
});

export const deleteAssetMock = (id: string, fail?: string): MockedResponse => ({
  request: { query: DELETE_MEDIA_ASSET, variables: { id } },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { deleteMediaAsset: true } },
});

export const makeTarget = (over: Partial<PodBannerTarget> = {}): PodBannerTarget => ({
  pod_id: 'pod1',
  title: 'Sunset run',
  club_name: 'Run Club',
  city_name: 'Pune',
  weekday: 'Saturday',
  date: '6 Dec',
  time: '6:00 AM',
  place: 'Baner Hills',
  price: '₹299',
  photo_urls: ['https://ik.imagekit.io/duncit/pods/run.jpg'],
  ...over,
});

export const targetMock = (link: string, target: PodBannerTarget = makeTarget()): MockedResponse => ({
  request: { query: POD_BANNER_TARGET, variables: { link } },
  result: { data: { podBannerTarget: { __typename: 'PodBannerTarget', ...target } } },
});

export const targetErrorMock = (link: string, message: string): MockedResponse => ({
  request: { query: POD_BANNER_TARGET, variables: { link } },
  result: { errors: [new GraphQLError(message)] },
});

export const makeBanner = (over: Partial<PodBanner> = {}): PodBanner => ({
  id: 'b1',
  name: 'Sunset run · Portrait',
  pod_id: 'pod1',
  pod_title: 'Sunset run',
  pod_start: '2026-12-06T00:30:00.000Z',
  club_name: 'Run Club',
  city_name: 'Pune',
  pod_url: 'https://app.duncit.com/club/run-club/pod/abc123',
  engine: 'TEMPLATE',
  size: 'PORTRAIT',
  width: 1080,
  height: 1350,
  image_url: 'https://ik.imagekit.io/duncit/banners/b1.jpg',
  template: { style: 'SPORT_NIGHT', background_asset_id: 'bg1', photo_asset_id: null, logo_asset_ids: ['a1'], sticker_asset_id: null, headline: 'Run at dawn', cta_text: '' },
  design_json: '',
  asset_ids: ['bg1', 'a1'],
  tracking_url: 'https://duncit.com/aB3xY9Zq',
  created_by_name: 'Asha',
  updated_by_name: 'Ravi',
  created_at: '2026-11-28T10:00:00.000Z',
  updated_at: '2026-11-29T09:00:00.000Z',
  ...over,
});

const typedBanner = (banner: PodBanner) => ({
  __typename: 'PodBanner',
  ...banner,
  template: banner.template ? { __typename: 'PodBannerTemplate', ...banner.template } : null,
});

export const bannerMock = (banner: PodBanner): MockedResponse => ({
  request: { query: POD_BANNER, variables: { id: banner.id } },
  result: { data: { podBanner: typedBanner(banner) } },
});

export const bannerErrorMock = (id: string, message: string): MockedResponse => ({
  request: { query: POD_BANNER, variables: { id } },
  result: { errors: [new GraphQLError(message)] },
});

export const createBannerMock = (input: PodBannerTemplateInput, made: PodBanner): MockedResponse => ({
  request: { query: CREATE_POD_BANNER, variables: { input } },
  result: { data: { createPodBanner: typedBanner(made) } },
});

export const createBannerErrorMock = (input: PodBannerTemplateInput, message: string): MockedResponse => ({
  request: { query: CREATE_POD_BANNER, variables: { input } },
  result: { errors: [new GraphQLError(message)] },
});

export const updateBannerMock = (id: string, input: PodBannerTemplateUpdate, saved: PodBanner | null, fail?: string): MockedResponse => ({
  request: { query: UPDATE_POD_BANNER, variables: { id, input } },
  result: fail || !saved ? { errors: [new GraphQLError(fail ?? 'failed')] } : { data: { updatePodBanner: typedBanner(saved) } },
});

export const deleteBannerMock = (id: string, fail?: string): MockedResponse => ({
  request: { query: DELETE_POD_BANNER, variables: { id } },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { deletePodBanner: true } },
});
