<script lang="ts">
  // 通用模态壳（Svelte 5 runes + snippets）：标题栏/底部操作区/焦点陷阱/滚动锁。
  // 关闭契约：Esc、遮罩、右上角 X 都走 requestClose；dirty=true 时先经全局
  // askConfirm 确认放弃修改，与设置页收起编辑器的口径一致。
  // 注意：全局 ConfirmDialog 的层级（z-[100]）高于本壳（z-[90]）。
  import { X } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import { askConfirm, confirmState } from '#lib/confirm.svelte.ts';

  let {
    open = true,
    onclose,
    title = '',
    wide = false,
    dirty = false,
    head,
    foot,
    children
  }: {
    open?: boolean;
    onclose?: () => void;
    title?: string;
    wide?: boolean;
    /** 表单有未保存修改时，关闭前先弹「放弃修改？」 */
    dirty?: boolean;
    head?: Snippet;
    foot?: Snippet;
    children: Snippet;
  } = $props();

  let panel = $state<HTMLDivElement | null>(null);
  let asking = false;

  async function requestClose() {
    if (!onclose || asking) return;
    if (!dirty) {
      onclose();
      return;
    }
    asking = true;
    const ok = await askConfirm({
      title: '放弃未保存的修改？',
      description: '关闭后本次填写的内容不会保留。',
      confirmText: '放弃修改',
      cancelText: '继续编辑',
      danger: true
    });
    asking = false;
    if (ok) onclose();
  }

  const FOCUSABLE =
    'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  function onKey(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      // 确认框开着时 Esc 归确认框（它在捕获阶段已 stopPropagation，这里是双保险）。
      if (confirmState.current) return;
      void requestClose();
      return;
    }
    if (event.key !== 'Tab' || !panel) return;
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!active || !panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  $effect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // 打开即把焦点收进面板（面板 tabindex=-1）；Tab 陷阱负责在可聚焦元素间循环。
    // 不直接聚焦第一个控件，避免表单弹窗一打开就弹出移动端键盘/出现焦点环噪声。
    panel?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  });
</script>

<svelte:window onkeydown={onKey} />

{#if open}
  <div class="fixed inset-0 z-[90] flex items-center justify-center p-4">
    <button
      type="button"
      aria-label="关闭弹窗"
      class="absolute inset-0 h-full w-full cursor-default border-0 bg-black/40 p-0"
      onclick={() => void requestClose()}
    ></button>
    <div
      bind:this={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title || undefined}
      tabindex="-1"
      class="relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl outline-none {wide
        ? 'max-w-2xl'
        : 'max-w-md'}"
    >
      {#if head}
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          {@render head()}
        </div>
      {:else if title}
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 class="min-w-0 truncate fs-15 font-semibold text-ink">{title}</h2>
          <button
            type="button"
            class="btn-text h-7 w-7 shrink-0 !p-0"
            aria-label="关闭弹窗"
            onclick={() => void requestClose()}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      {/if}
      <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {@render children()}
      </div>
      {#if foot}
        <div class="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          {@render foot()}
        </div>
      {/if}
    </div>
  </div>
{/if}
