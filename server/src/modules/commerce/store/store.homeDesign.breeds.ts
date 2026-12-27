import { slugify } from './store.shared';
import { StoreBreedModel, type StoreBreedPet } from './storeBreed.model';

/** Where Duncit's own media library serves the breed photos from (free Pexels photos, uploaded there once). */
const MEDIA = 'https://server.duncit.com/media/';

const DOGS = [
  ['Indie', '8f408221-445c-41dd-a31b-bc0add7418e7-breed-indie.jpg'],
  ['Labrador', '040ac9ba-76e5-418d-9d11-d8f537d28ea8-breed-labrador.jpg'],
  ['Golden Retriever', 'ed26063b-28db-42bb-b493-34bcabd777c9-breed-golden-retriever.jpg'],
  ['German Shepherd', '77495261-f00c-4dd4-af7e-f0e92ac4cd06-breed-german-shepherd.jpg'],
  ['Pomeranian', '7f61470c-ba8e-455f-a839-c58a0f99c840-breed-pomeranian.jpg'],
  ['Indian Spitz', '2ed75d94-3f6f-43a6-a09e-355b974080f0-breed-spitz.jpg'],
  ['Shih Tzu', '758b0f13-85d7-43ef-b597-07d73f2838df-breed-shih-tzu.jpg'],
  ['Pug', '75574a44-94fc-4b0a-ae09-925ff7bd5424-breed-pug.jpg'],
  ['Beagle', 'c698d735-5cfd-4aa8-b34f-0e6bfadf6cf4-breed-beagle.jpg'],
  ['Rottweiler', 'b4b609f7-fb04-4875-92fe-b0e2813dcb83-breed-rottweiler.jpg'],
  ['Siberian Husky', '1e6841c6-b571-4719-b4bb-8d403e0b5ae2-breed-husky.jpg'],
  ['Poodle', '4f857d4d-314e-4b9e-b247-c4c5ba6f56cd-breed-poodle.jpg'],
  ['Dachshund', 'b6048cfc-fd4e-41b4-a2a7-011f7710a68e-breed-dachshund.jpg'],
  ['Cocker Spaniel', 'f739729a-8101-42df-9ff2-238ed138d6be-breed-cocker-spaniel.jpg'],
  ['Lhasa Apso', '4a3bccde-df86-4eb8-a2e4-6fa92c6e8432-breed-lhasa-apso.jpg'],
  ['Boxer', 'bf6a355e-d8e2-4e71-b96a-a03f40c17ca5-breed-boxer.jpg'],
  ['Doberman', '2bd236c7-5b66-4c56-80af-27a8c22318e4-breed-doberman.jpg'],
  ['French Bulldog', 'b5e4caa5-37a9-4c24-b9a8-25b22ee223ec-breed-french-bulldog.jpg'],
] as const;

const CATS = [
  ['Indie cat', '97d1613e-e52a-45a2-b6bb-14fa13f86449-breed-indie-cat.jpg'],
  ['Persian', 'a3cb5ef1-bb11-4aa1-a251-c7bc4c1a7a4f-breed-persian.jpg'],
  ['Siamese', '0bdd6ce2-e21c-44d2-957b-626871479c85-breed-siamese.jpg'],
  ['Maine Coon', '8308c123-d5a6-42ac-8123-26ff8dc1b2e1-breed-maine-coon.jpg'],
  ['Bengal', 'a5d4946c-7368-4fad-abc7-906a0a5b39fc-breed-bengal.jpg'],
  ['British Shorthair', 'cd6ad11f-280f-4d12-94b1-2f171f7dfb99-breed-british-shorthair.jpg'],
] as const;

const breedsOf = (pet: StoreBreedPet, list: readonly (readonly [string, string])[], from: number) =>
  list.map(([name, file], index) => ({ name, slug: slugify(name), pet, image_url: `${MEDIA}${file}`, sort_order: from + index }));

/** The breeds the page opens with, at zero votes. A store that already lists any keeps its own list. */
export async function seedBreeds() {
  if (await StoreBreedModel.exists({})) return;
  await StoreBreedModel.create([...breedsOf('DOG', DOGS, 0), ...breedsOf('CAT', CATS, DOGS.length)]);
}
