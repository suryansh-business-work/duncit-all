import type { ArtUrl } from './store.homeDesign.layout';
import { StoreBlogModel } from './storeBlog.model';

const p = (...lines: string[]) => lines.map((line) => `<p>${line}</p>`).join('');
const list = (...lines: string[]) => `<ul>${lines.map((line) => `<li><p>${line}</p></li>`).join('')}</ul>`;
const part = (heading: string, body: string) => `<h2>${heading}</h2>${body}`;

/** The blog's first posts: short, practical, and careful to send health questions to a vet. */
const POSTS = [
  {
    slug: 'how-to-switch-your-dogs-food',
    topic: 'Food',
    title: 'How to switch your dog to a new food',
    excerpt: 'A sudden change can upset a stomach. Mix it in over about a week instead.',
    art: 'blog-food.webp',
    image_alt: 'A golden puppy eating from a red Duncit bowl',
    content_html:
      p('Dogs get used to what is in the bowl. Change it overnight and you may be cleaning up after it, so give it about a week.') +
      part('The slow mix', list('Days 1 and 2: about a quarter new food, the rest old.', 'Days 3 and 4: half and half.', 'Days 5 and 6: three quarters new.', 'Day 7: all new, if things look normal.')) +
      part('Watch for', p('Loose stools for a day can happen. Go back a step and slow down. Repeated vomiting, blood, or a dog who will not eat or drink needs a vet, not a blog.')) +
      part('Puppies and seniors', p('Puppies need a food made for growing dogs. Older dogs, and any dog with a health condition, should change food only after a word with your vet.')),
  },
  {
    slug: 'collar-or-harness-for-walks',
    topic: 'Walks',
    title: 'Collar or harness: which one for walks?',
    excerpt: 'A collar carries the name tag. For a dog who pulls, a harness is kinder to the neck.',
    art: 'blog-walk.webp',
    image_alt: 'A golden retriever walking in a red Duncit harness',
    content_html:
      p('Most dogs end up with both. The collar stays on for the name tag; the harness comes out for the walk.') +
      part('Pick a harness if', list('Your dog pulls. The strain goes to the chest, not the throat.', 'You have a small dog, a flat-faced breed or a cat.', 'You walk near traffic and want a firmer hold.')) +
      part('Get the fit right', list('Measure around the widest part of the chest.', 'You should be able to slide two fingers under every strap.', 'Check again every few weeks while a puppy is growing.')) +
      part('Before the first real walk', p('Let your pet wear it at home for ten minutes with a treat or two. The street is exciting enough without new clothes.')),
  },
  {
    slug: 'clean-paws-after-a-muddy-walk',
    topic: 'Grooming',
    title: 'Clean paws after a muddy walk, in five minutes',
    excerpt: 'Wipe, dry, check between the toes. That is most of it.',
    art: 'blog-care.webp',
    image_alt: 'A pack of Duncit dog wipes',
    content_html:
      p('You do not need a bath after every walk. Too many baths dry the skin. A quick clean at the door is enough on most days.') +
      part('At the door', list('Wipe each paw, top and bottom, with a pet wipe. Skip household and baby wipes: what is in them is not made for pets.', 'Part the toes and look for stones, thorns or ticks.', 'Dry the paws well. Damp fur between the toes is where trouble starts.', 'Finish with the belly and the tail, where mud hides.')) +
      part('When to see a vet', p('Limping, swelling, a cut that keeps opening, or a paw your pet will not stop licking.')),
  },
  {
    slug: 'first-week-with-a-cat',
    topic: 'New pets',
    title: 'The first week with a new cat',
    excerpt: 'One quiet room, a litter tray and patience. The cat will do the rest.',
    art: 'blog-cat.webp',
    image_alt: 'A tabby cat in a red Duncit collar with a bell',
    content_html:
      p('A new home is a lot of smells at once. Start small and let the cat choose the pace.') +
      part('Set up one room', list('A litter tray in one corner; food and water in another.', 'Something to scratch, or your sofa becomes it.', 'A box or a covered bed to hide in. Hiding is normal at first.')) +
      part('Let them come to you', p('Sit on the floor and read something. Offer a hand to sniff. Slow blinks are friendly; being picked up on day one is not.')) +
      part('Book the vet', p('See a vet in the first week for vaccinations, worming and a general check. Until then, keep the windows shut and the cat indoors.')),
  },
] as const;

/** Adds the posts whose address is free, so a blog the operator already runs is only added to. */
export async function seedBlog(art: ArtUrl) {
  const taken = new Set((await StoreBlogModel.find({}).select('slug').lean()).map((post) => post.slug));
  const fresh = POSTS.filter((post) => !taken.has(post.slug));
  await StoreBlogModel.create(fresh.map(({ art: file, ...post }, index) => ({ ...post, image_url: art(file), dark_image_url: art(file), sort_order: taken.size + index })));
}
