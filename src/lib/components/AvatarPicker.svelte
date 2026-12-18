<script lang="ts">
  import {
    AVATAR_COLORS,
    AVATAR_SHAPES,
    shuffleAvatar,
    type Avatar
  } from '$lib/avatars';
  import { playCue } from '$lib/sound';
  import AvatarIcon from './AvatarIcon.svelte';
  import Icon from './Icon.svelte';

  let {
    avatar = $bindable(),
    disabled = false,
    compact = false
  }: {
    avatar: Avatar;
    disabled?: boolean;
    compact?: boolean;
  } = $props();

  let shapeName = $derived(AVATAR_SHAPES[avatar.shape]?.name ?? 'Shape');
  let colorName = $derived(AVATAR_COLORS[avatar.color]?.name ?? 'Color');

  function doShuffle() {
    avatar = shuffleAvatar(avatar);
    playCue('tap');
  }
</script>

<div class="mc-avatar-card" class:compact>
  <div class="mc-avatar-stage">
    <AvatarIcon {avatar} size={compact ? 96 : 132} />
  </div>
  <div class="mc-avatar-meta">{colorName} · {shapeName}</div>
  <div class="mc-avatar-controls">
    <button
      type="button"
      class="mc-btn mc-btn-paper mc-shuffle-btn"
      {disabled}
      onclick={doShuffle}
    >
      <Icon name="dice" size={18} />
      <span>Shuffle</span>
    </button>
  </div>
</div>
