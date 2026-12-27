import type { ArtUrl } from './store.homeDesign.layout';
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
  ['Chihuahua', '2508f033-4c15-4366-85eb-9c8d0a0787b6-breed-chihuahua.jpg'],
  ['Great Dane', 'b2214bbe-3aa6-497d-8a34-89405d4b876a-breed-great-dane.jpg'],
  ['Saint Bernard', '9c725d81-f88c-4062-ad67-4bc780aee660-breed-saint-bernard.jpg'],
  ['English Bulldog', '6cf51bce-2285-446e-a573-ec7222b13612-breed-english-bulldog.jpg'],
  ['Pit Bull', 'c175984c-93cf-4c40-a4a0-174148f480f0-breed-pit-bull.jpg'],
  ['Belgian Malinois', '124ecab2-e701-4393-b159-a22c95bb2e5e-breed-belgian-malinois.jpg'],
  ['Maltese', '65a6a2c1-74f2-427e-b80a-d2bf6606a7e1-breed-maltese.jpg'],
  ['Yorkshire Terrier', '64a48aa8-9eae-4bc6-8c26-0317b989ff81-breed-yorkshire-terrier.jpg'],
  ['Tibetan Mastiff', '798d2b68-7e5d-44dc-88cf-61ee7957382f-breed-tibetan-mastiff.jpg'],
  ['Border Collie', 'b4ffcc49-1b8d-4ddc-bc6d-9d2132be7906-breed-border-collie.jpg'],
  ['Akita', '57c0b777-56ee-4583-a8be-b216a817fc07-breed-akita.jpg'],
  ['Shiba Inu', '7351e2d9-2924-4f70-9c1e-73e4f49ef9fe-breed-shiba-inu.jpg'],
  ['Chow Chow', '4686466c-dc57-498c-9bdd-435e0720863e-breed-chow-chow.jpg'],
  ['Samoyed', 'c56b4c4f-320d-4c2f-b38a-2f35c753c358-breed-samoyed.jpg'],
  ['Alaskan Malamute', 'cdc7fec0-c89d-43d6-aab4-b7224def8100-breed-malamute.jpg'],
  ['Corgi', 'f0d71e5d-5de0-4584-aded-a2e9341f7c8b-breed-corgi.jpg'],
  ['Jack Russell Terrier', 'b9d5dd6e-edec-4bc2-856f-03bd6f91c792-breed-jack-russell.jpg'],
  ['Bull Terrier', 'ecc7d146-0e90-4459-9c64-7f768aa42c61-breed-bull-terrier.jpg'],
  ['Bichon Frise', 'a01809ae-4634-42b0-a486-843bdcb5958b-breed-bichon-frise.jpg'],
  ['Cane Corso', 'ed27f405-9786-4ea1-9f26-31e12799ab5c-breed-cane-corso.jpg'],
  ['Bernese Mountain Dog', '78042f81-f69e-4a8f-b2b8-318630208706-breed-bernese.jpg'],
  ['Australian Shepherd', '94b8ad38-8866-483f-8501-26cea7b56b85-breed-australian-shepherd.jpg'],
  ['Basset Hound', '90e7416b-e50f-4287-bf6d-62cd4e6961bf-breed-basset-hound.jpg'],
  ['Cavalier King Charles Spaniel', '48f4a148-47e3-48a6-8abb-cb6a762ee5b9-breed-cavalier.jpg'],
  ['Schnauzer', 'd606a479-8a9e-4f3c-a8a3-1033000724cd-breed-schnauzer.jpg'],
  ['Greyhound', '492df908-f8af-4d70-a2c2-d1d9f28a47ce-breed-greyhound.jpg'],
  ['Weimaraner', '8d01ea10-c799-44e6-955b-9259d4805d4f-breed-weimaraner.jpg'],
  ['Rough Collie', 'f098d285-2c1e-485f-8b1c-b06080523206-breed-rough-collie.jpg'],
  ['Shar Pei', '507923e1-ee19-42de-8abe-2239d45aa38c-breed-shar-pei.jpg'],
  ['Pekingese', '8783a79b-ba54-4aa2-aece-b0b1adbd088d-breed-pekingese.jpg'],
  ['Papillon', '576830b0-90d3-4f95-9963-33b7eacbc70f-breed-papillon.jpg'],
] as const;

const CATS = [
  ['Indie cat', '97d1613e-e52a-45a2-b6bb-14fa13f86449-breed-indie-cat.jpg'],
  ['Persian', 'a3cb5ef1-bb11-4aa1-a251-c7bc4c1a7a4f-breed-persian.jpg'],
  ['Siamese', '0bdd6ce2-e21c-44d2-957b-626871479c85-breed-siamese.jpg'],
  ['Maine Coon', '8308c123-d5a6-42ac-8123-26ff8dc1b2e1-breed-maine-coon.jpg'],
  ['Bengal', 'a5d4946c-7368-4fad-abc7-906a0a5b39fc-breed-bengal.jpg'],
  ['British Shorthair', 'cd6ad11f-280f-4d12-94b1-2f171f7dfb99-breed-british-shorthair.jpg'],
  ['Himalayan', '9c15bb56-e0b6-4c30-82b7-96642efea168-breed-himalayan.jpg'],
  ['Ragdoll', 'a9e0b1ed-088c-445a-b39a-c87cb36629ae-breed-ragdoll.jpg'],
  ['Scottish Fold', '1ac2f402-5f02-416c-99b4-7239a948eca7-breed-scottish-fold.jpg'],
  ['Russian Blue', '8362fe72-db5e-437a-a581-1bfb9c8c14c7-breed-russian-blue.jpg'],
  ['Exotic Shorthair', 'ee93e170-b549-45e5-bcf5-fe220c04d2b4-breed-exotic-shorthair.jpg'],
  ['Turkish Angora', 'f2e39112-39ba-4bcc-84ba-c2665e91b762-breed-turkish-angora.jpg'],
  ['Sphynx', '1047bcb4-d111-4217-b746-efb4442d8fdf-breed-sphynx.jpg'],
  ['Norwegian Forest', 'b92802aa-3bc7-4e9f-8d96-1ec6632db0ca-breed-norwegian-forest.jpg'],
  ['Siberian', 'b273e80f-8928-4d3d-90b0-fba42a952352-breed-siberian-cat.jpg'],
  ['Abyssinian', '225b31b8-9bf5-41fd-874b-afb912ee68a1-breed-abyssinian.jpg'],
] as const;

/** Indian breeds no free photo library has: made for the store, and kept with its own art. */
const INDIAN_DOGS = [
  ['Rajapalayam', 'breed-rajapalayam.webp'],
  ['Mudhol Hound', 'breed-mudhol-hound.webp'],
] as const;

type Listed = readonly (readonly [string, string])[];

const breedsOf = (pet: StoreBreedPet, list: Listed, urlOf: (file: string) => string, from: number) =>
  list.map(([name, file], index) => ({ name, slug: slugify(name), pet, image_url: urlOf(file), sort_order: from + index }));

const media = (file: string) => `${MEDIA}${file}`;

const allBreeds = (art: ArtUrl) => [
  ...breedsOf('DOG', DOGS, media, 0),
  ...breedsOf('DOG', INDIAN_DOGS, art, DOGS.length),
  ...breedsOf('CAT', CATS, media, DOGS.length + INDIAN_DOGS.length),
];

/** The breeds the page opens with, at zero votes. A store that already lists any keeps its own list. */
export async function seedBreeds(art: ArtUrl) {
  if (await StoreBreedModel.exists({})) return;
  await StoreBreedModel.create(allBreeds(art));
}

/** Adds the breeds a list does not have yet; the ones on it, and their votes, stay as they are. */
export async function addMissingBreeds(art: ArtUrl) {
  await StoreBreedModel.bulkWrite(
    allBreeds(art).map(({ slug, ...breed }) => ({ updateOne: { filter: { slug }, update: { $setOnInsert: { ...breed, votes: 0, is_active: true } }, upsert: true } }))
  );
}
