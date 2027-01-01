package store

// 同步历史的保留上限：按插入时间保留最近 N 条，避免无限增长。
const syncHistoryCap = 500

// SyncRun 一次源同步的历史记录（API 展示用）。
type SyncRun struct {
	ID         int64  `json:"id"`
	Source     string `json:"source"`
	StartedAt  int64  `json:"started_at"`
	FinishedAt int64  `json:"finished_at"`
	Status     string `json:"status"` // ok / error
	Count      int    `json:"count"`  // 本次实际变更条数（与 sources.last_count 同口径）
	Error      string `json:"error"`
	Trigger    string `json:"trigger"` // schedule / manual
}

// RecordSyncRun 追加一条同步历史，并把超出上限的旧记录清掉。
func (s *Store) RecordSyncRun(source string, startedAt, finishedAt int64, status string, count int, errMsg, trigger string) error {
	if _, err := s.DB.Exec(`INSERT INTO sync_history (source, started_at, finished_at, status, count, error, trigger)
		VALUES (?,?,?,?,?,?,?)`,
		source, startedAt, finishedAt, status, count, errMsg, trigger); err != nil {
		return err
	}
	_, err := s.DB.Exec(`DELETE FROM sync_history WHERE id NOT IN (
		SELECT id FROM sync_history ORDER BY id DESC LIMIT ?)`, syncHistoryCap)
	return err
}

// ListSyncRuns 列出同步历史，source 为空时列全部源；按开始时间倒序。
func (s *Store) ListSyncRuns(source string, limit int) ([]SyncRun, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}
	query := `SELECT id, source, started_at, finished_at, status, count, error, trigger
		FROM sync_history`
	args := []any{}
	if source != "" {
		query += ` WHERE source = ?`
		args = append(args, source)
	}
	query += ` ORDER BY started_at DESC, id DESC LIMIT ?`
	args = append(args, limit)

	rows, err := s.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SyncRun, 0, limit)
	for rows.Next() {
		var r SyncRun
		if err := rows.Scan(&r.ID, &r.Source, &r.StartedAt, &r.FinishedAt, &r.Status, &r.Count, &r.Error, &r.Trigger); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
