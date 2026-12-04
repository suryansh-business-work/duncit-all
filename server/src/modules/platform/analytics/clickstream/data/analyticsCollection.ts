/**
 * The few operations deletion, retention and the storage dashboard run on an
 * analytics collection — typed by what they do rather than by any one model,
 * so one list (clickstreamDataTypes.ts) can hold every clickstream model.
 */

import type { PipelineStage } from 'mongoose';

type Filter = Record<string, unknown>;

export interface FindChain {
  sort(order: Record<string, 1 | -1>): FindChain;
  limit(count: number): FindChain;
  select(fields: string): FindChain;
  lean<T>(): PromiseLike<T>;
}

export interface AnalyticsCollection {
  readonly collection: { readonly collectionName: string };
  countDocuments(filter: Filter): PromiseLike<number>;
  deleteMany(filter: Filter): PromiseLike<{ deletedCount: number }>;
  updateMany(filter: Filter, update: Filter): PromiseLike<unknown>;
  find(filter: Filter): FindChain;
  aggregate<T>(pipeline: PipelineStage[]): PromiseLike<T[]>;
}
