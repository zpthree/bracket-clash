<script lang="ts">
  import { onMount } from 'svelte';
  import type { PublicParticipant } from '$lib/domain';
  import { initSoundPreference, playCue, setSoundMuted } from '$lib/sound';
  import AvatarIcon from './AvatarIcon.svelte';
  import Icon from './Icon.svelte';

  let {
    me = null,
    isHost = false,
    onEditProfile,
    navHref = '',
    navLabel = '',
    ctaHref = '/create',
    ctaLabel = 'Host a room'
  }: {
    me?: PublicParticipant | null;
    isHost?: boolean;
    onEditProfile?: () => void;
    navHref?: string;
    navLabel?: string;
    ctaHref?: string;
    ctaLabel?: string;
  } = $props();

  let muted = $state(false);
  onMount(() => {
    muted = initSoundPreference();
  });

  function toggleSound() {
    muted = !muted;
    setSoundMuted(muted);
    if (!muted) playCue('tap');
  }
</script>

<header class="mc-header">
  <a class="mc-brand" href="/">
    <span class="mc-wordmark">BRACKET <Icon name="cross" /> CLASH</span>
  </a>

  <div class="mc-header-right">
    {#if navHref && navLabel}
      <a class="mc-header-nav" href={navHref}>{navLabel}</a>
    {/if}
    <button
      type="button"
      class="mc-sound-btn"
      onclick={toggleSound}
      aria-label={muted ? 'Turn on sounds' : 'Mute sounds'}
      title={muted ? 'Turn on sounds' : 'Mute sounds'}
    >
      <Icon name={muted ? 'mute' : 'volume'} size={22} />
    </button>

    {#if me}
      {#if onEditProfile}
        <button type="button" class="mc-user-pill" onclick={onEditProfile} title="Edit display name or avatar">
          <AvatarIcon avatar={me.avatar} size={34} />
          <span class="mc-user-name">{me.name}</span>
          {#if isHost || me.isHost}
            <b class="mc-badge-host">HOST</b>
          {/if}
        </button>
      {:else}
        <div class="mc-user-pill">
          <AvatarIcon avatar={me.avatar} size={34} />
          <span class="mc-user-name">{me.name}</span>
          {#if isHost || me.isHost}
            <b class="mc-badge-host">HOST</b>
          {/if}
        </div>
      {/if}
    {:else}
      <a class="mc-user-pill mc-user-cta" href={ctaHref}>
        <span>{ctaLabel}</span>
      </a>
    {/if}
  </div>
</header>
