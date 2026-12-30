# AGENTS.md

面向 AI 代理的项目约定。跨仓库契约以 `Felix2yu/.github` 为准，HTTP 规范见
[`docs/api-contract.md`](https://github.com/Felix2yu/.github/blob/main/docs/api-contract.md)。

## 项目概览

观复（guanfu）是个人数据聚合应用：按天聚合多源数据（记账、到访、照片、健康、演出、日记等）。
Go 1.27 单二进制（标准库 `net/http`，无框架），modernc.org/sqlite，无 CGO；
前端 SvelteKit 3 + Svelte 5 + Tailwind v4（adapter-static），产物 `go:embed` 内嵌。
容器用公共基镜按 `PUID/PGID` 降权，`/app/data` 持久化 SQLite。

## 目录

- `cmd/guanfu/`：唯一 main 包；版本由 CI 注入
- `internal/api/`：HTTP 层（`writeJSON` / `writeErr` / `internalErr`）；`internal/sync/` 各源同步引擎；`internal/store/`、`internal/settings/`、`internal/config/`
- `internal/web/`：`//go:embed all:dist` 的前端产物托管
- `web/`：SvelteKit 前端工程
- `scripts/build.sh`：唯一构建实现，Makefile `build` 只调它
- `docs/观复规划.md`：数据源调研与接入规划

## 命令

```bash
make build / dev / test / lint / lint-strict / fmt / docker / clean
```

前端一律用 pnpm，禁止生成 `package-lock.json` / `yarn.lock` / `bun.lockb`。

## HTTP 契约

- 路由前缀 `/api/v1`（存量冻结，不再新增版本号），新片段用小写 kebab-case、复数、`{id}`
- 提供免鉴权 `GET /healthz`（同时保留 `/api/v1/health` 别名）
- 错误体冻结为 `{"code":500,"message":"..."}`；5xx 统一走 `internalErr`，原文只进日志
- 鉴权：页面与读接口在本机默认开放；`POST /api/v1/ingest/event` 配了 `GUANFU_INGEST_TOKEN` 才认 Bearer
- 配置优先级 `flag > env > 配置 > 默认`；凭据只走环境变量，不落文件；环境变量前缀 `GUANFU_`
- 内嵌 SQLite 的 `backup` 子命令按 `.github/docs/backup.md` 实现
- 内置只读 MCP（HTTP `/mcp` 与 `guanfu mcp` stdio）按 `.github/docs/mcp-contract.md`：
  官方 go-sdk、无状态 Streamable HTTP、工具带 `readOnlyHint` 注解

## 改动后自查

1. `gofmt -l ./cmd ./internal` 无输出
2. `go vet ./...`
3. `go test ./...`
4. `cd web && pnpm run check && pnpm run build`
5. `make lint`

## 不要做

- 不要引入 chi / gin / echo；标准库 `http.ServeMux` 方法路由够用
- 不要为统一而改名既有 `/api/v1` 路径或改写响应信封
- 不要把 `err.Error()`、SQL 或路径拼进 5xx 响应
- 不要把凭据写进配置表或仓库文件；设置页只回显「配没配、在哪」
