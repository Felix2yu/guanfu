package sources

import (
	"net/http"
	"time"
)

// sourceHTTPClient 供所有源适配器复用同一个 Transport/连接池。
// 之前每个适配器每次同步都新建 &http.Client：新连接池无法复用、旧 Transport
// 的空闲连接要拖到 idle 超时才释放，TLS 缓冲也重复分配。
// 各源原本 10~30 秒的超时统一按上限 30 秒兜底。
var sourceHTTPClient = &http.Client{Timeout: 30 * time.Second}
