/**
 * Atomic per-source SCOUT quota reservation.
 *
 * Both the initial insert and conflict update consult the current source
 * registry daily_limit inside the same D1 statement. A request that read an
 * older, higher limit cannot reserve against it after an Owner lowers quota.
 * The conflict update also enforces the rolling 60-second request window.
 */
export const SCOUT_QUOTA_RESERVATION_SQL =
  'INSERT INTO scout_source_daily_usage(source_id,usage_date,request_count,last_requested_at) ' +
  'SELECT ?,?,1,? WHERE EXISTS (SELECT 1 FROM source_registry WHERE id=? AND daily_limit BETWEEN 1 AND 10) ' +
  'ON CONFLICT(source_id,usage_date) DO UPDATE SET request_count=request_count+1,last_requested_at=excluded.last_requested_at,updated_at=CURRENT_TIMESTAMP ' +
  'WHERE request_count<(SELECT daily_limit FROM source_registry WHERE id=excluded.source_id AND daily_limit BETWEEN 1 AND 10) ' +
  'AND (last_requested_at IS NULL OR last_requested_at<=?)';
