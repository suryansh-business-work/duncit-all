import type { AnalyticsWindow } from './window';

/** The pieces the money reports share when PostgreSQL answers them. Amounts are whole paise there and rupees in every answer. */

/** The calendar day a moment falls on, in the time zone named by a parameter. */
export const dayOf = (time: string, zone: string) => `to_char(${time} AT TIME ZONE ${zone}, 'YYYY-MM-DD')`;

/** A sum in rupees, 0 for no rows. */
export const rupees = (paise: string, only = 'true') => `coalesce(sum(${paise}) FILTER (WHERE ${only}), 0) / 100.0::float8`;

/** How long a set of rows waited in all, in milliseconds. */
export const waited = (from: string, to: string, only = 'true') =>
  `coalesce(sum(extract(epoch FROM (${to} - ${from})) * 1000) FILTER (WHERE ${only}), 0)::float8`;

export const between = (time: string) => `${time} >= $1 AND ${time} < $2`;

/** `$1` to `$5` of `perDaySql`. */
export const periodValues = ({ from, to, prevFrom, prevTo, zone }: AnalyticsWindow) => [from, to, prevFrom, prevTo, zone];

/** What `perDay` asks MongoDB: rows whose `time` falls in either period, summed per day and marked with the period. */
export const perDaySql = (from: string, time: string, sums = 'count(*) AS value') => `
  SELECT json_build_object('day', ${dayOf(time, '$5')}, 'current', ${time} >= $1) AS _id, ${sums}
  FROM ${from} AND ((${time} >= $1 AND ${time} < $2) OR (${time} >= $3 AND ${time} < $4))
  GROUP BY ${dayOf(time, '$5')}, ${time} >= $1`;
