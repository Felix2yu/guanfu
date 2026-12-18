<script lang="ts">
  // 行内横幅：页面主体内需要留在屏幕上的语义提示（查询失败、降级说明等）。
  // 与 Toaster 的分工：Toast 是操作后的瞬时反馈（2.6–6s 自动消失），Banner 是页面状态，
  // 不自动消失。色调与 React 版 components/Banner.tsx 对齐：
  // error=neg、success=pos、warning=amber、info=中性 surface。
  import { AlertTriangle, CheckCircle2, Info, XCircle } from '@lucide/svelte';
  import type { Snippet } from 'svelte';

  type BannerTone = 'error' | 'success' | 'warning' | 'info';

  let {
    tone = 'info',
    title,
    class: className = '',
    children
  }: {
    tone?: BannerTone;
    title?: string;
    class?: string;
    children?: Snippet;
  } = $props();

  const TONE_CLASS: Record<BannerTone, string> = {
    error: 'border-neg/40 bg-neg/10 text-neg',
    success: 'border-pos/40 bg-pos/10 text-pos',
    warning: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    info: 'border-line bg-surface-2 text-ink-2'
  };

  const ICONS = {
    error: XCircle,
    success: CheckCircle2,
    warning: AlertTriangle,
    info: Info
  } as const;

  let Icon = $derived(ICONS[tone]);
</script>

<div
  role={tone === 'error' ? 'alert' : 'status'}
  class="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 fs-125 {TONE_CLASS[
    tone
  ]} {className}"
>
  <Icon size={16} class="mt-0.5 shrink-0" aria-hidden="true" />
  <div class="min-w-0">
    {#if title}
      <p class="font-medium">{title}</p>
    {/if}
    {#if children}
      <div class="leading-relaxed {title ? 'mt-0.5 fs-115 opacity-90' : ''}">
        {@render children()}
      </div>
    {/if}
  </div>
</div>
