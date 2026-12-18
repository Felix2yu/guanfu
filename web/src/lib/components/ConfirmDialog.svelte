<script lang="ts">
  // 全局确认对话框宿主：状态在 confirm.svelte.ts，这里只负责渲染与焦点行为。
  // 行为契约与 React 侧 ConfirmProvider 对齐：Esc/遮罩=取消、Tab 焦点陷阱、
  // 危险动作初始焦点落在「取消」并使用 neg 危险色调。
  import { TriangleAlert } from '@lucide/svelte';
  import { answerConfirm, confirmState } from '#lib/confirm.svelte.ts';

  let panel = $state<HTMLDivElement | null>(null);
  let cancelBtn = $state<HTMLButtonElement | null>(null);
  let okBtn = $state<HTMLButtonElement | null>(null);

  function trapFocus(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      answerConfirm(false);
      return;
    }
    if (event.key !== 'Tab' || !panel) return;
    const items = panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // pending 出现时锁滚动、挂捕获阶段键盘监听并安置初始焦点；消失时全部还原。
  $effect(() => {
    const pending = confirmState.current;
    if (!pending) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (pending.danger ? cancelBtn : okBtn)?.focus();
    window.addEventListener('keydown', trapFocus, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', trapFocus, true);
    };
  });
</script>

{#if confirmState.current}
  {@const pending = confirmState.current}
  <div class="fixed inset-0 z-[100] flex items-center justify-center p-4">
    <!-- 遮罩用真正的 button：既是点击关闭层，也不触发静态元素交互的 a11y 规则。 -->
    <button
      type="button"
      aria-label="关闭确认框"
      class="absolute inset-0 h-full w-full cursor-default border-0 bg-black/40 p-0"
      onclick={() => answerConfirm(false)}
    ></button>
    <div
      bind:this={panel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gf-confirm-title"
      aria-describedby={pending.description ? 'gf-confirm-desc' : undefined}
      class="relative w-full max-w-sm rounded-xl border border-line bg-surface p-4 shadow-xl"
    >
      <div class="flex items-start gap-3">
        {#if pending.danger}
          <span
            class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neg/15 text-neg"
          >
            <TriangleAlert size={17} aria-hidden="true" />
          </span>
        {/if}
        <div class="min-w-0">
          <h2 id="gf-confirm-title" class="fs-15 font-semibold text-ink">{pending.title}</h2>
          {#if pending.description}
            <p id="gf-confirm-desc" class="mt-1 fs-125 leading-relaxed text-ink-2">
              {pending.description}
            </p>
          {/if}
        </div>
      </div>
      <div class="mt-4 flex justify-end gap-2">
        <button
          bind:this={cancelBtn}
          type="button"
          class="btn"
          onclick={() => answerConfirm(false)}
        >
          {pending.cancelText ?? '取消'}
        </button>
        <button
          bind:this={okBtn}
          type="button"
          class={pending.danger
            ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-neg/40 bg-neg/15 px-2.5 py-1.5 fs-12 font-medium text-neg transition-colors hover:bg-neg/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-neg'
            : 'btn btn-primary'}
          onclick={() => answerConfirm(true)}
        >
          {pending.confirmText ?? '确认'}
        </button>
      </div>
    </div>
  </div>
{/if}
