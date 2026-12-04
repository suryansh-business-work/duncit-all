import {
  blankAutoPodForm,
  buildAutoPodInput,
  makeAutoPodSchema,
  type AutoPodFormValues,
} from '@/components/club-admin/auto-pod/autoPod.form';
import { CategoryMediaType, PodMode } from '@/generated/graphql/graphql';

const t = (key: string) => key;
const schema = makeAutoPodSchema(t);

const valid = (patch: Partial<AutoPodFormValues> = {}): AutoPodFormValues => ({
  ...blankAutoPodForm,
  pod_title: '  Sunday Run  ',
  pod_description: 'An easy 5k by the lake',
  media_text: 'https://img.example/a.jpg',
  ...patch,
});

const messagesFor = (values: AutoPodFormValues, field: keyof AutoPodFormValues) => {
  const result = schema.safeParse(values);
  if (result.success) return [];
  return result.error.issues
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message);
};

describe('makeAutoPodSchema', () => {
  it('accepts a template with a title, a description and a cover image, trimming the title', () => {
    const result = schema.safeParse(valid());
    expect(result.success).toBe(true);
    expect(result.success && result.data.pod_title).toBe('Sunday Run');
  });

  it('asks for a title, then a longer one', () => {
    expect(messagesFor(valid({ pod_title: '   ' }), 'pod_title')).toContain(
      'podForm.validation.titleRequired',
    );
    expect(messagesFor(valid({ pod_title: 'ab' }), 'pod_title')).toEqual([
      'podForm.validation.titleShort',
    ]);
    expect(messagesFor(valid({ pod_title: 'x'.repeat(121) }), 'pod_title')).toHaveLength(1);
  });

  it('asks for a description, then a longer one', () => {
    expect(messagesFor(valid({ pod_description: '' }), 'pod_description')).toContain(
      'podForm.validation.descriptionRequired',
    );
    expect(messagesFor(valid({ pod_description: 'too short' }), 'pod_description')).toEqual([
      'podForm.validation.descriptionShort',
    ]);
  });

  it('needs at least one image — a video alone is not a cover', () => {
    expect(messagesFor(valid({ media_text: '' }), 'media_text')).toEqual([
      'podForm.autoPod.mediaRequired',
    ]);
    expect(messagesFor(valid({ media_text: 'https://v.example/clip.mp4' }), 'media_text')).toEqual([
      'podForm.autoPod.mediaRequired',
    ]);
    expect(
      messagesFor(
        valid({ media_text: 'https://v.example/clip.mp4\nhttps://img.example/b.png' }),
        'media_text',
      ),
    ).toEqual([]);
  });

  it('refuses products on a virtual pod but allows them on a physical one', () => {
    const products = [{ product_id: 'p1', quantity: 2 }];
    expect(
      messagesFor(valid({ pod_mode: 'VIRTUAL', product_requests: products }), 'product_requests'),
    ).toEqual(['podForm.validation.virtualNoProducts']);
    expect(messagesFor(valid({ product_requests: products }), 'product_requests')).toEqual([]);
  });

  it('caps the chip lists at twenty entries of forty characters', () => {
    expect(
      messagesFor(valid({ what_this_pod_offers: ['x'.repeat(41)] }), 'what_this_pod_offers'),
    ).toHaveLength(1);
    expect(
      messagesFor(
        valid({ available_perks: Array.from({ length: 21 }, (_, i) => `p${i}`) }),
        'available_perks',
      ),
    ).toHaveLength(1);
  });
});

describe('buildAutoPodInput', () => {
  it('maps a physical template onto CreateAutoPodInput with the club category', () => {
    const input = buildAutoPodInput(
      valid({
        pod_title: '  Sunday Run ',
        media_text: 'https://img.example/a.jpg\n\n https://v.example/clip.mp4 ',
        pod_hashtag: ['#run', 'lake'],
        reel_url: '  ',
        what_this_pod_offers: ['Water'],
        available_perks: ['Medal'],
        product_requests: [{ product_id: 'p1', quantity: 2 }],
        pod_info: 'Bring shoes',
      }),
      'sub-1',
    );
    expect(input).toEqual({
      pod_title: 'Sunday Run',
      pod_description: 'An easy 5k by the lake',
      sub_category_id: 'sub-1',
      pod_mode: PodMode.Physical,
      pod_images_and_videos: [
        { url: 'https://img.example/a.jpg', type: CategoryMediaType.Image },
        { url: 'https://v.example/clip.mp4', type: CategoryMediaType.Video },
      ],
      pod_info: 'Bring shoes',
      pod_hashtag: ['run', 'lake'],
      reel_url: null,
      what_this_pod_offers: ['Water'],
      available_perks: ['Medal'],
      product_requests: [{ product_id: 'p1', quantity: 2 }],
    });
  });

  it('sends a virtual template without products and keeps a reel', () => {
    const input = buildAutoPodInput(
      valid({
        pod_mode: 'VIRTUAL',
        reel_url: ' https://reel.example/r.mp4 ',
        product_requests: [{ product_id: 'p1', quantity: 1 }],
      }),
      'sub-2',
    );
    expect(input.pod_mode).toBe(PodMode.Virtual);
    expect(input.product_requests).toEqual([]);
    expect(input.reel_url).toBe('https://reel.example/r.mp4');
  });
});
