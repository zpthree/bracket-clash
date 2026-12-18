<script lang="ts">
  export type IconName =
    | 'volume'
    | 'mute'
    | 'copy'
    | 'arrow'
    | 'cross'
    | 'close'
    | 'gear'
    | 'tick'
    | 'clock'
    | 'bracket'
    | 'dice'
    | 'trophy'
    | 'users'
    | 'plus'
    | 'search'
    | 'palette'
    | 'shapes'
    | 'play';

  let { name, size = 20, class: className = '' }: { name: IconName; size?: number; class?: string } = $props();
</script>

<svg
  viewBox="0 0 24 24"
  width={size}
  height={size}
  class={`mc-icon ${className}`}
  xmlns="http://www.w3.org/2000/svg"
  aria-hidden="true"
>
  <g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    {#if name === 'volume'}
      <path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 010 8m3-11a10 10 0 010 14" />
    {:else if name === 'mute'}
      <path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6l-6 6" />
    {:else if name === 'copy'}
      <rect x="8" y="8" width="12.5" height="13" rx="1.5" />
      <path d="M5 16H3V3h12v2" />
    {:else if name === 'arrow'}
      <path d="M3 12h17m-7-7 7 7-7 7" />
    {:else if name === 'cross'}
      <path fill="var(--amber)" stroke="none" d="M2 6 7 3l5 6 7-8-1 4 4-1-7 9 7 6-5 2-5-6-8 8 1-4-4 1 8-8Z" />
    {:else if name === 'close'}
      <path d="M5 5l14 14M19 5 5 19" />
    {:else if name === 'gear'}
      <path d="M4 6h4m5 0h7M4 18h4m5 0h7M4 12h9m5 0h2" />
      <circle cx="10" cy="6" r="2.3" />
      <circle cx="15" cy="12" r="2.3" />
      <circle cx="10" cy="18" r="2.3" />
    {:else if name === 'tick'}
      <path d="M3 12l6 6L21 5" />
    {:else if name === 'clock'}
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v6l4 2" />
    {:else if name === 'bracket'}
      <path d="M2 3h6v7H2M2 14h6v7H2m6-14h6v10H8m6-5h8" />
    {:else if name === 'dice'}
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path stroke-width="3.6" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" />
    {:else if name === 'trophy'}
      <path d="M6 3h12v4q0 7-6 8-6-1-6-8ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v5m-5 1h10" />
    {:else if name === 'users'}
      <circle cx="9" cy="8" r="4" />
      <path d="M2 20v-2q1-4 7-4t7 4v2m0-16q6 4 0 8m3 3q3 1 3 5" />
    {:else if name === 'plus'}
      <path d="M12 5v14M5 12h14" />
    {:else if name === 'search'}
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    {:else if name === 'palette'}
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    {:else if name === 'shapes'}
      <path d="M12 3l4.5 7.5h-9z" />
      <rect x="4" y="13.5" width="6.5" height="6.5" />
      <circle cx="16.5" cy="16.75" r="3.25" />
    {:else if name === 'play'}
      <circle cx="12" cy="12" r="10" />
      <path d="M9.5 7.5 17 12l-7.5 4.5Z" fill="currentColor" stroke="none" />
    {/if}
  </g>
</svg>
