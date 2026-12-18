// 全站唯一的轻反馈通道（Svelte 5 runes）。
// 原生 alert 会卡住整个页面、移动端样式不可控，而且一关闭就什么都不剩：
// 写操作失败必须留在屏幕上够久，让人来得及截图重试。
// 来源：qiansi 生产验证版本（web/src/lib/toast.svelte.ts），各仓可按自己的
// 错误文案习惯调整 fail()，但状态形状与 TTL 分层保持一致。

export type ToastKind = 'ok' | 'error' | 'info';

export type ToastItem = {
  id: number;
  kind: ToastKind;
  text: string;
  /** 带 undo 的条目会挂一个「撤销」按钮，UNDO_MS 后连同动作一起消失 */
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
};

export const toasts = $state<ToastItem[]>([]);

const TTL: Record<ToastKind, number> = { ok: 2600, info: 3000, error: 6000 };
// 可逆操作的反悔窗口：操作后 5 秒内可以撤销。
export const UNDO_MS = 5000;

let seq = 0;
// 纯定时器句柄表：不参与渲染，用普通对象即可（Svelte 的 prefer-svelte-reactivity
// 规则会要求 Map 换成响应式 SvelteMap，但这里没有任何订阅者）。
const timers: Record<number, ReturnType<typeof setTimeout>> = {};

export function dismiss(id: number): void {
  const t = timers[id];
  if (t) {
    clearTimeout(t);
    delete timers[id];
  }
  const i = toasts.findIndex((x) => x.id === id);
  if (i >= 0) toasts.splice(i, 1);
}

function push(
  kind: ToastKind,
  text: string,
  ms?: number,
  undo?: { label: string; run: () => void | Promise<void> }
): number {
  const item: ToastItem = { id: ++seq, kind, text };
  if (undo) {
    item.undoLabel = undo.label;
    item.onUndo = undo.run;
  }
  toasts.push(item);
  // 只留最近几条，连续失败时不要把屏幕堆满。
  while (toasts.length > 4) dismiss(toasts[0].id);
  schedule(item.id, ms ?? TTL[kind]);
  return item.id;
}

function schedule(id: number, ms: number): void {
  timers[id] = setTimeout(() => dismiss(id), ms);
}

// fetch 抛的是 Error，服务端文案已经在 message 里；字符串、undefined 等形态也要能显示。
export function errText(err: unknown): string {
  if (err instanceof Error) return err.message || '请求失败';
  const s = String(err ?? '');
  return s && s !== 'undefined' ? s : '未知错误';
}

export const toast = {
  ok: (text: string) => push('ok', text),
  info: (text: string) => push('info', text),
  error: (text: string) => push('error', text),
  /** 写操作失败的统一出口：主语由调用方给（「保存失败」），宾语用服务端的人话。 */
  fail: (action: string, err: unknown) => push('error', `${action}：${errText(err)}`),
  /** 可逆操作（归档、完成、改状态）用这条：UNDO_MS 内点「撤销」回到原样。 */
  undoable: (text: string, run: () => void | Promise<void>, label = '撤销') =>
    push('ok', text, UNDO_MS, { label, run })
};

export async function runUndo(item: ToastItem): Promise<void> {
  const id = item.id;
  dismiss(id);
  await item.onUndo?.();
}
