// 统一的二次确认状态层（Svelte 5 runes）：替换散落的 window.confirm。
// 组件只负责渲染 confirmState.current；任意模块/组件用 `await askConfirm({...})`
// 拿到布尔结果，写法与原生 confirm 一致，但样式、焦点与移动端行为可控。
export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  /**
   * 丢弃未保存修改、删除等不可逆动作：确认按钮走 neg 危险样式，
   * 且初始焦点落在「取消」上，防止回车误触。
   */
  danger?: boolean;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

// 单例队列：同一时刻只有一个确认框。后开的确认会把前一个按「取消」结算，
// 避免两个弹层堆叠、resolve 顺序和视觉层级都无法追踪。
export const confirmState = $state<{ current: PendingConfirm | null }>({ current: null });

export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  if (confirmState.current) {
    confirmState.current.resolve(false);
    confirmState.current = null;
  }
  return new Promise<boolean>((resolve) => {
    confirmState.current = { ...options, resolve };
  });
}

export function answerConfirm(ok: boolean): void {
  const pending = confirmState.current;
  if (!pending) return;
  confirmState.current = null;
  pending.resolve(ok);
}
