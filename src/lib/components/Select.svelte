<script lang="ts">
  export interface SelectOption {
    value: string;
    label: string;
  }

  let {
    id,
    options,
    value,
    disabled = false,
    ariaLabel = 'Select option',
    onchange
  }: {
    id?: string;
    options: readonly SelectOption[];
    value: string;
    disabled?: boolean;
    ariaLabel?: string;
    onchange?: (value: string) => void;
  } = $props();

  let open = $state(false);
  let activeIndex = $state(0);
  let rootEl = $state<HTMLDivElement>();

  let selectedOption = $derived(options.find((opt) => opt.value === value) ?? options[0]);

  function openMenu() {
    if (disabled) return;
    const idx = options.findIndex((opt) => opt.value === value);
    activeIndex = idx >= 0 ? idx : 0;
    open = true;
  }

  function closeMenu() {
    open = false;
  }

  function choose(nextValue: string) {
    open = false;
    if (nextValue !== value) {
      onchange?.(nextValue);
    }
  }

  function onTriggerKeydown(event: KeyboardEvent) {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        activeIndex = (activeIndex + delta + options.length) % options.length;
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) {
        choose(options[activeIndex].value);
      } else {
        openMenu();
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeMenu();
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      activeIndex = 0;
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      activeIndex = options.length - 1;
    }
  }

  function onWindowPointerDown(event: PointerEvent) {
    if (!open || !rootEl) return;
    if (!rootEl.contains(event.target as Node)) {
      closeMenu();
    }
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} />

<div class="mc-select-wrap" bind:this={rootEl}>
  <button
    {id}
    type="button"
    class="mc-select-trigger"
    class:open
    {disabled}
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={ariaLabel}
    onclick={() => { if (open) closeMenu(); else openMenu(); }}
    onkeydown={onTriggerKeydown}
  >
    <span>{selectedOption?.label ?? ''}</span>
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      class="mc-select-chevron"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" />
    </svg>
  </button>

  {#if open}
    <ul class="mc-select-menu" role="listbox" aria-label={ariaLabel}>
      {#each options as option, idx (option.value)}
        {@const isSelected = option.value === value}
        <li role="presentation">
          <button
            type="button"
            role="option"
            class="mc-select-option"
            class:selected={isSelected}
            class:focused={idx === activeIndex}
            aria-selected={isSelected}
            onmouseenter={() => { activeIndex = idx; }}
            onclick={() => choose(option.value)}
          >
            <span>{option.label}</span>
            {#if isSelected}
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="square" />
              </svg>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
