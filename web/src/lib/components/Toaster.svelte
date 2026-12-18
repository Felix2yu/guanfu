<script lang="ts">
  // 全局轻反馈宿主：挂在根布局一次即可。成功/失败/可撤销提示都走这里，
  // 不使用原生 alert。视觉用 guanfu 自己的 surface/line/pos/neg token 与 fs-* 字号。
  import { AlertTriangle, Check, Info, X } from '@lucide/svelte';
  import { dismiss, runUndo, toasts } from '#lib/toast.svelte.ts';

  const ICON = { ok: Check, error: AlertTriangle, info: Info } as const;
  const ICON_CLASS = {
    ok: 'text-pos',
    error: 'text-neg',
    info: 'text-ink-2'
  } as const;
</script>

<div
  class="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex flex-col items-center gap-2 px-4"
  role="status"
  aria-live="polite"
>
  {#each toasts as item (item.id)}
    {@const Icon = ICON[item.kind]}
    <div
      class="toast-item pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 shadow-lg"
    >
      <span class="mt-0.5 shrink-0 {ICON_CLASS[item.kind]}">
        <Icon size={15} aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1 fs-125 break-words text-ink">{item.text}</span>
      {#if item.onUndo}
        <button
          type="button"
          class="btn shrink-0 !px-2 !py-0.5 fs-11"
          onclick={() => runUndo(item)}
        >
          {item.undoLabel}
        </button>
      {/if}
      <button
        type="button"
        class="-mt-0.5 -mr-1 btn-text h-6 w-6 shrink-0 !p-0"
        title="关闭"
        aria-label="关闭提示"
        onclick={() => dismiss(item.id)}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  {/each}
</div>

<style>
  .toast-item {
    animation: gf-toast-in 0.18s cubic-bezier(0.22, 0.8, 0.3, 1);
  }
  @keyframes gf-toast-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast-item {
      animation: none;
    }
  }
</style>
