import { useTheme } from '@mui/material/styles';

/** The pictures an operator can give a tile, a slide or a banner. */
export interface ItemPictures {
  image_url: string;
  mobile_image_url?: string;
  dark_image_url: string;
  dark_mobile_image_url?: string;
}

export interface ItemPicture {
  wide: string;
  /** What a phone shows: its own picture, or the wide one. */
  phone: string;
  /** In the dark look with only a picture made for the light one: the words beside it keep their light-look inks. */
  lightOnly: boolean;
}

/** Which of an item's pictures the shopper's look calls for. */
export function pictureOf(item: ItemPictures, mode: 'light' | 'dark'): ItemPicture {
  const dark = mode === 'dark' && item.dark_image_url !== '';
  const wide = dark ? item.dark_image_url : item.image_url;
  const phone = dark ? item.dark_mobile_image_url : item.mobile_image_url;
  return { wide, phone: phone || wide, lightOnly: mode === 'dark' && !dark && wide !== '' };
}

export function useItemPicture(item: ItemPictures): ItemPicture {
  const { palette } = useTheme();
  return pictureOf(item, palette.mode);
}
