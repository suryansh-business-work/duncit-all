import mongoose from 'mongoose';
import { searchPlugin } from './search.plugin';

/** Registered from the top of `src/index.ts`: a global plugin reaches only the models compiled after it. */
mongoose.plugin(searchPlugin);
