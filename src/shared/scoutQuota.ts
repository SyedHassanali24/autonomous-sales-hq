/**
 * Atomic per-source SCOUT quota reservation.
 *
 * The conflict update succeeds only when both the daily counter has capacity
 * and the prior request is outside the rolling 60-second window.
 */
export const SCOUT_QUOTA_RESERVATION_SQL =
  'INSERT INTO scout_source_daily_usage(source_id,usage_date,request_count,last_requested_at) VALUES(?,?,1,?) ' +
  'ON CONFLICT(source_id,usage_date) DO UPDATE SET request_count=request_count+1,last_requested_at=excluded.last_requested_at,updated_at=CURRENT_TIMESTAMP ' +
  'WHERE request_count<? AND (last_requested_at IS NULL OR last_requested_at<=?)';
