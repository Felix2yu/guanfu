package store

import "testing"

func TestSyncHistoryRecordAndList(t *testing.T) {
	st, err := Open(t.TempDir() + "/test.db")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	runs := []SyncRun{
		{Source: "huozhi", StartedAt: 100, FinishedAt: 105, Status: "ok", Count: 3, Trigger: "schedule"},
		{Source: "huozhi", StartedAt: 200, FinishedAt: 210, Status: "error", Count: 1, Error: "超时", Trigger: "manual"},
		{Source: "zhichang", StartedAt: 150, FinishedAt: 152, Status: "ok", Count: 0, Trigger: "manual"},
	}
	for _, r := range runs {
		if err := st.RecordSyncRun(r.Source, r.StartedAt, r.FinishedAt, r.Status, r.Count, r.Error, r.Trigger); err != nil {
			t.Fatal(err)
		}
	}

	all, err := st.ListSyncRuns("", 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != 3 {
		t.Fatalf("应列出 3 条，实际 %d: %v", len(all), all)
	}
	// 按开始时间倒序：huozhi@200 → zhichang@150 → huozhi@100
	if all[0].Source != "huozhi" || all[0].StartedAt != 200 || all[0].Status != "error" ||
		all[0].Error != "超时" || all[0].Trigger != "manual" || all[0].Count != 1 {
		t.Fatalf("首条记录不符: %+v", all[0])
	}
	if all[1].Source != "zhichang" {
		t.Fatalf("第二应为 zhichang: %+v", all[1])
	}

	only, err := st.ListSyncRuns("huozhi", 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(only) != 2 {
		t.Fatalf("按源过滤应得 2 条，实际 %d: %v", len(only), only)
	}

	limited, err := st.ListSyncRuns("", 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(limited) != 2 {
		t.Fatalf("limit=2 应截断为 2 条，实际 %d", len(limited))
	}
}

func TestSyncHistoryPrune(t *testing.T) {
	st, err := Open(t.TempDir() + "/test.db")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	for i := 0; i < syncHistoryCap+50; i++ {
		if err := st.RecordSyncRun("huozhi", int64(i), int64(i), "ok", 0, "", "schedule"); err != nil {
			t.Fatal(err)
		}
	}
	// 列表接口上限 200，这里直接数表里的行数验证清理逻辑。
	var n int
	if err := st.DB.QueryRow(`SELECT COUNT(*) FROM sync_history`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != syncHistoryCap {
		t.Fatalf("超出上限的旧记录应被清理，保留 %d 条，实际 %d", syncHistoryCap, n)
	}
	all, err := st.ListSyncRuns("", 200)
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != 200 {
		t.Fatalf("limit 上限 200，实际 %d", len(all))
	}
	// 保留的是最近插入的（started_at 最大）
	if all[0].StartedAt != int64(syncHistoryCap+49) {
		t.Fatalf("最新记录应在前: %+v", all[0])
	}
}
