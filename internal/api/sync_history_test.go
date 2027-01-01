package api

import (
	"encoding/json"
	"net/http/httptest"
	"testing"

	"github.com/Felix2yu/guanfu/internal/store"
)

func TestSyncHistoryEndpoint(t *testing.T) {
	srv, st := newTestServer(t, nil)
	if err := st.RecordSyncRun("huozhi", 100, 105, "ok", 2, "", "schedule"); err != nil {
		t.Fatal(err)
	}
	if err := st.RecordSyncRun("zhichang", 200, 210, "error", 0, "boom", "manual"); err != nil {
		t.Fatal(err)
	}

	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/sync-history", nil))
	var resp struct {
		Code int             `json:"code"`
		Data []store.SyncRun `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if resp.Code != 0 || len(resp.Data) != 2 {
		t.Fatalf("应返回 2 条，实际 code=%d data=%v", resp.Code, resp.Data)
	}
	if resp.Data[0].Source != "zhichang" || resp.Data[0].Status != "error" || resp.Data[0].Error != "boom" {
		t.Fatalf("首条应为 zhichang 的失败记录: %+v", resp.Data[0])
	}

	rec = httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/sync-history?source=huozhi", nil))
	resp.Data = nil
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if len(resp.Data) != 1 || resp.Data[0].Source != "huozhi" || resp.Data[0].Count != 2 {
		t.Fatalf("按源过滤不符: %+v", resp.Data)
	}

	rec = httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/sync-history?limit=abc", nil))
	if rec.Code != 400 {
		t.Fatalf("非法 limit 应 400，实际 %d", rec.Code)
	}

	rec = httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/sync-history?source=bad%20name", nil))
	if rec.Code != 400 {
		t.Fatalf("非法 source 应 400，实际 %d", rec.Code)
	}
}
