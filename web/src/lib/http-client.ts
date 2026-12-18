/**
 * 框架无关的 HTTP 客户端参考实现（前端统一治理 · 批次 2）。
 *
 * 分发方式：本文件由 scripts/sync-web-preset.py 逐字节同步到试点仓
 * （当前 feixi / guanfu 的 web/src/lib/http-client.ts）。**不要直接改应用仓里的副本**：
 * 要演进就改标准仓 .github/web-presets/ 后重新同步。
 *
 * 边界（刻意不做的事）：
 * - 只做传输层：超时、外部信号合并、读 body、错误形状、401 注入点、credentials 策略；
 * - 不认识任何后端 envelope。{code,data,message} / {error} / 裸文本 / 204 空响应
 *   全部由各仓传入的 resolveErrorMessage / normalize 适配，业务契约留在业务仓；
 * - 不依赖 React/Svelte，也不引入运行时依赖，只使用 DOM 的 fetch / AbortSignal。
 */

/** 统一错误形状：HTTP 状态码 + 机器可读 code（业务 envelope 码或内置字符串码）+ 可展示 message。 */
export interface ApiErrorInit {
  status: number;
  code?: string | number | null;
  message: string;
  /** 已解析的响应体（JSON 成功时为对象，否则为原始文本）；仅供上层取字段，不要直接渲染。 */
  body?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | number | null;
  readonly body: unknown;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code ?? null;
    this.body = init.body;
  }
}

/** 传给错误文案/成功归一化钩子的上下文。 */
export interface ResponseContext {
  response: Response;
  /** 等同 response.status，单独露出省得钩子再碰 response。 */
  status: number;
  /** 已读完的原始响应文本（空 body 为 ''）。 */
  text: string;
  /** JSON.parse 成功时的值；空 body 或非法 JSON 时为 undefined。 */
  json: unknown;
  /** text 是否为合法 JSON（区分「合法的 null/数字」与「解析失败」）。 */
  jsonOk: boolean;
}

export interface HttpClientOptions {
  /** 拼到每个 path 前的前缀（如 '/api/v1'）；path 为绝对 http(s) URL 时不拼。 */
  baseUrl?: string;
  /** 统一超时，默认 30_000ms；单次请求可用 RequestOptions.timeoutMs 覆盖；0 表示不设超时。 */
  timeoutMs?: number;
  /**
   * 凭据策略，默认 'same-origin'：这些应用都由各自 Go 二进制同源 embed 托管，
   * Cookie/会话天然随同源请求发送；仅在独立跨域部署时才需要显式传 'include'。
   */
  credentials?: RequestCredentials;
  /** 每个请求都带的默认头；单次请求传入的同名头覆盖它。 */
  headers?: HeadersInit;
  /**
   * 401 统一注入点：清会话、跳登录、发全局事件都在这里做；支持 async（会先 await 再抛错）。
   * 钩子自身抛错会取代原始 ApiError 向外传播。
   */
  onUnauthorized?: (error: ApiError) => void | Promise<void>;
  /** 从非 2xx 响应里提取后端错误文案（按各仓错误 envelope 实现）；返回 undefined 走兜底。 */
  resolveErrorMessage?: (ctx: ResponseContext) => string | undefined;
  /** 从非 2xx 响应里提取机器可读 code；默认 null。 */
  resolveErrorCode?: (ctx: ResponseContext) => string | number | null | undefined;
  /**
   * 成功响应归一化（拆 envelope、保留纯文本、处理 204）。默认实现见 defaultNormalize：
   * 204 -> undefined；按 content-type 决定 JSON/文本；声明 JSON 但解析失败时容错返回原文。
   */
  normalize?: <T>(ctx: ResponseContext) => T;
  /** 非 2xx 且 resolveErrorMessage 无结果时的兜底文案；默认 `HTTP {status}: <text 前 200 字>`。 */
  fallbackErrorMessage?: (ctx: ResponseContext) => string;
}

export interface RequestOptions extends RequestInit {
  /** 单次请求超时覆盖；传 0 关闭超时。 */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

/** 开箱即用的默认客户端：同源 + 30s；需要 envelope 适配的仓请用 createHttpClient 自建。 */
export const http = createHttpClient();

export function createHttpClient(options: HttpClientOptions = {}) {
  const {
    baseUrl,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    credentials = 'same-origin',
    headers: defaultHeaders,
    onUnauthorized,
    resolveErrorMessage,
    resolveErrorCode,
    normalize = defaultNormalize,
    fallbackErrorMessage = defaultFallbackErrorMessage
  } = options;

  async function request<T>(path: string, requestOptions: RequestOptions = {}): Promise<T> {
    const { timeoutMs: callTimeoutMs, signal: callerSignal, headers, ...init } = requestOptions;
    const effectiveTimeout = callTimeoutMs ?? timeoutMs;

    // 超时信号与调用方信号合并：任一 abort 都会中止 fetch。
    const signals: AbortSignal[] = [];
    let timeoutSignal: AbortSignal | null = null;
    if (effectiveTimeout > 0) {
      timeoutSignal = AbortSignal.timeout(effectiveTimeout);
      signals.push(timeoutSignal);
    }
    if (callerSignal) signals.push(callerSignal);
    const signal =
      signals.length === 0
        ? undefined
        : signals.length === 1
          ? signals[0]
          : AbortSignal.any(signals);

    let response: Response;
    try {
      response = await fetch(joinUrl(baseUrl, path), {
        ...init,
        credentials,
        headers: mergeHeaders(defaultHeaders, headers),
        signal
      });
    } catch (err) {
      // 调用方主动取消：保留原生 AbortError 与 AbortController 语义，不包装。
      if (callerSignal?.aborted && isAbortError(err)) throw err;
      if (isAbortError(err)) {
        const timedOut = timeoutSignal?.aborted === true && callerSignal?.aborted !== true;
        throw new ApiError({
          status: 0,
          code: timedOut ? 'TIMEOUT' : 'ABORTED',
          message: timedOut ? `请求超时（${effectiveTimeout}ms）` : '请求已取消'
        });
      }
      // 断网 / DNS / CORS 等 fetch 层失败：归一为 status=0 的 ApiError，message 保留底层原因。
      throw new ApiError({
        status: 0,
        code: 'NETWORK',
        message: err instanceof Error ? err.message : '网络请求失败'
      });
    }

    const text = await response.text();
    const parsed = parseJson(text);
    const ctx: ResponseContext = {
      response,
      status: response.status,
      text,
      json: parsed.value,
      jsonOk: parsed.ok
    };

    if (!response.ok) {
      const message = resolveErrorMessage?.(ctx) || fallbackErrorMessage(ctx);
      const error = new ApiError({
        status: response.status,
        code: resolveErrorCode?.(ctx) ?? null,
        message,
        body: parsed.ok ? parsed.value : text
      });
      if (response.status === 401 && onUnauthorized) await onUnauthorized(error);
      throw error;
    }

    return normalize<T>(ctx);
  }

  return { request };
}

/**
 * 默认成功归一化，沿用 feixi 验证过的策略：
 * 格式由响应头决定而不是请求路径——text/plain 的 "OK"、长得像 JSON 的 ping 正文都保持文本；
 * 204 与空 body 返回 undefined；content-type 声明 JSON 但解析失败时不抛 SyntaxError，
 * 把原文交还给调用方（网关脏响应/截断响应更可诊断）。
 */
export function defaultNormalize<T>(ctx: ResponseContext): T {
  if (ctx.status === 204) return undefined as T;
  const contentType = ctx.response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return ctx.text as unknown as T;
  if (ctx.text === '') return undefined as T;
  return (ctx.jsonOk ? ctx.json : ctx.text) as T;
}

function defaultFallbackErrorMessage(ctx: ResponseContext): string {
  return `HTTP ${ctx.status}${ctx.text ? `: ${ctx.text.slice(0, 200)}` : ''}`;
}

function joinUrl(baseUrl: string | undefined, path: string): string {
  if (!baseUrl) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return baseUrl.replace(/\/+$/, '') + (path.startsWith('/') ? path : `/${path}`);
}

function mergeHeaders(base: HeadersInit | undefined, extra: HeadersInit | undefined): Headers {
  const merged = new Headers(base);
  new Headers(extra).forEach((value, key) => merged.set(key, value));
  return merged;
}

function parseJson(text: string): { value: unknown; ok: boolean } {
  if (text === '') return { value: undefined, ok: false };
  try {
    return { value: JSON.parse(text) as unknown, ok: true };
  } catch {
    return { value: undefined, ok: false };
  }
}

function isAbortError(err: unknown): boolean {
  // AbortSignal.timeout() 在 Chrome/Node 中以 name=TimeoutError 的 DOMException reject。
  return (
    err instanceof DOMException &&
    (err.name === 'AbortError' || err.name === 'TimeoutError')
  );
}
