import { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { expandCategoryIds } from '@modules/pods/search/search.service';

/**
 * The records a word names elsewhere, so a search for a city or an activity
 * also finds what is filed under it.
 */

/** Categories of that name, with everything filed beneath them. */
export async function categoryIdsNamed(rx: RegExp): Promise<Types.ObjectId[]> {
  const found = await CategoryModel.find({ name: rx, is_active: true }).select('_id').lean();
  const ids = await expandCategoryIds(found.map((category) => String(category._id)));
  return ids.map((id) => new Types.ObjectId(id));
}

/** Cities of that name. */
export async function locationIdsNamed(rx: RegExp): Promise<unknown[]> {
  return LocationModel.find({ $or: [{ city: rx }, { location_name: rx }], is_active: true }).distinct('_id');
}
