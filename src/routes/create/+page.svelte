<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { randomAvatar, type Avatar } from '$lib/avatars';
  import { message, tournamentRequest } from '$lib/client';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import AvatarPicker from '$lib/components/AvatarPicker.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import TieBreakerSetting from '$lib/components/TieBreakerSetting.svelte';
  import {
    bracketSizeFor,
    DEFAULT_TIE_BREAKER,
    DEFAULT_TIME_LIMIT_SECONDS,
    MAX_ENTRANTS,
    MAX_TIME_LIMIT_SECONDS,
    MIN_ENTRANTS,
    MIN_TIME_LIMIT_SECONDS,
    type TieBreaker
  } from '$lib/domain';

  let ready = $state(false);
  let name = $state('');
  let hostName = $state('');
  let hostAvatar = $state<Avatar>({ shape: 0, color: 0 });
  let entrants = $state<string[]>(['', '']);
  let timerMode = $state<'none' | 'preset' | 'custom'>('preset');
  let timeLimitSeconds = $state<number>(DEFAULT_TIME_LIMIT_SECONDS);
  let endRoundWhenAllVoted = $state(false);
  let tieBreaker = $state<TieBreaker>(DEFAULT_TIE_BREAKER);
  let showPaste = $state(false);
  let pasteText = $state('');
  let busy = $state(false);
  let createError = $state('');

  const endpoint = '/api/tournaments';

  const timePresets = [
    { label: '30s', seconds: 30 },
    { label: '1m', seconds: 60 },
    { label: '2m', seconds: 120 },
    { label: '5m', seconds: 300 }
  ];

  onMount(() => {
    ready = true;
    hostAvatar = randomAvatar();
  });

  let bracketSize = $derived(bracketSizeFor(entrants.length));
  let byes = $derived(bracketSize - entrants.length);
  let rounds = $derived(Math.round(Math.log2(bracketSize)));

  function addEntrant() {
    if (entrants.length >= MAX_ENTRANTS) return;
    entrants = [...entrants, ''];
  }

  function removeEntrant(index: number) {
    if (entrants.length <= MIN_ENTRANTS) return;
    entrants = entrants.filter((_, i) => i !== index);
  }

  function applyPaste() {
    const lines = pasteText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, MAX_ENTRANTS);
    if (lines.length < MIN_ENTRANTS) {
      createError = `Paste at least ${MIN_ENTRANTS} contender names (one per line).`;
      return;
    }
    createError = '';
    entrants = lines;
    pasteText = '';
    showPaste = false;
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    createError = '';
    try {
      const tournament = await tournamentRequest(endpoint, {
        name,
        entrants,
        timeLimitSeconds: timerMode === 'none' ? null : Number(timeLimitSeconds),
        endRoundWhenAllVoted,
        tieBreaker,
        hostName: hostName.trim() || 'Host',
        hostAvatar
      });
      await goto(`/t/${tournament.code}`);
    } catch (error) {
      createError = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Create a tournament | Bracket Clash</title>
  <meta name="description" content="Set up your contenders, configure tournament settings, and open a live joinable room." />
  <meta property="og:title" content="Create a tournament | Bracket Clash" />
  <meta property="og:description" content="Set up your contenders, configure tournament settings, and open a live joinable room." />
</svelte:head>

<div class="mc-app">
  <AppHeader ctaHref="/join" ctaLabel="Join a room" />

  <main id="main" class="mc-sheet-stage">
    <section class="mc-sheet mc-sheet-wide" aria-labelledby="create-heading">
      <div class="mc-sheet-head">
        <div>
          <h1 id="create-heading">Create a tournament</h1>
        </div>
        <a class="mc-exit-btn" href="/" aria-label="Back to home" title="Back to home">
          <Icon name="close" size={20} />
        </a>
      </div>

      <form onsubmit={create}>
        <div class="mc-create-grid">
          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <label class="mc-label" for="tournament-name">Tournament name</label>
              <input
                id="tournament-name"
                class="mc-input"
                bind:value={name}
                disabled={!ready}
                required
                maxlength="60"
                placeholder="e.g. Snack Showdown"
              />
            </div>

            <div>
              <label class="mc-label" for="host-name">Your display name</label>
              <input
                id="host-name"
                class="mc-input"
                bind:value={hostName}
                disabled={!ready}
                maxlength="24"
                placeholder="Host"
              />
            </div>

            <div>
              <span class="mc-label">Matchup timer</span>
              <div class="mc-presets">
                <button
                  type="button"
                  class="mc-preset-btn"
                  class:active={timerMode === 'none'}
                  disabled={!ready}
                  onclick={() => { timerMode = 'none'; }}
                >
                  No limit
                </button>
                {#each timePresets as preset}
                  <button
                    type="button"
                    class="mc-preset-btn"
                    class:active={timerMode === 'preset' && timeLimitSeconds === preset.seconds}
                    disabled={!ready}
                    onclick={() => { timerMode = 'preset'; timeLimitSeconds = preset.seconds; }}
                  >
                    {preset.label}
                  </button>
                {/each}
                <button
                  type="button"
                  class="mc-preset-btn"
                  class:active={timerMode === 'custom'}
                  disabled={!ready}
                  onclick={() => { timerMode = 'custom'; }}
                >
                  Custom
                </button>
              </div>
              {#if timerMode === 'custom'}
                <div style="margin-top: 10px;">
                  <label class="mc-label" for="time-limit">Matchup time limit in seconds</label>
                  <input
                    id="time-limit"
                    class="mc-input"
                    type="number"
                    min={MIN_TIME_LIMIT_SECONDS}
                    max={MAX_TIME_LIMIT_SECONDS}
                    step="1"
                    bind:value={timeLimitSeconds}
                    disabled={!ready}
                    required
                  />
                </div>
              {/if}
            </div>
          </div>

          <div>
            <span class="mc-label" style="margin-bottom: 6px;">Your host avatar</span>
            <AvatarPicker bind:avatar={hostAvatar} disabled={!ready} compact />
          </div>
        </div>

        {#if showPaste}
          <div style="margin-bottom: 16px;">
            <label class="mc-label" for="paste-entrants">Paste contenders (one per line)</label>
            <textarea
              id="paste-entrants"
              class="mc-textarea"
              rows="6"
              bind:value={pasteText}
              disabled={!ready}
              placeholder="Popcorn&#10;Nachos&#10;Fries&#10;Pretzels"
            ></textarea>
            <div class="mc-inline-actions">
              <button type="button" class="mc-btn mc-btn-amber" disabled={!ready} onclick={applyPaste}>Apply list</button>
              <button type="button" class="mc-btn" disabled={!ready} onclick={() => { showPaste = false; }}>Cancel</button>
            </div>
          </div>
        {:else}
          <div class="mc-entrant-grid">
            {#each entrants as _, index (index)}
              <div class="mc-entrant-item">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <input
                  id={'seed-' + index}
                  class="mc-input"
                  aria-label={`Seed ${String(index + 1).padStart(2, '0')}`}
                  bind:value={entrants[index]}
                  disabled={!ready}
                  required
                  maxlength="40"
                  placeholder={`Contender ${index + 1}`}
                />
                {#if entrants.length > MIN_ENTRANTS}
                  <button
                    type="button"
                    class="mc-remove-x"
                    disabled={!ready}
                    aria-label={`Remove Seed ${String(index + 1).padStart(2, '0')}`}
                    onclick={() => removeEntrant(index)}
                  >
                    <Icon name="close" size={16} />
                  </button>
                {/if}
              </div>
            {/each}
          </div>
          <div class="mc-inline-actions">
            <button type="button" class="mc-btn" disabled={!ready || entrants.length >= MAX_ENTRANTS} onclick={addEntrant}>
              <Icon name="plus" size={16} />
              <span>Add contender</span>
            </button>
            <button type="button" class="mc-btn mc-btn-paper" disabled={!ready} onclick={() => { showPaste = true; }}>
              <span>Paste list</span>
            </button>
          </div>
        {/if}

        {#snippet separator()}
          <Icon name="cross" class="mc-summary-cross" size={16} />
        {/snippet}

        <div class="mc-setting-heading">Tournament settings</div>
        <div class="mc-summary-bar" role="status">
          <span>{entrants.length} contenders</span>
          <span>{@render separator()}{rounds} {rounds === 1 ? 'round' : 'rounds'}</span>
          <span>{@render separator()}{byes === 0 ? 'No byes' : `${byes} first-round ${byes === 1 ? 'bye' : 'byes'}`}</span>
        </div>

        <div class="mc-switch-list">
          <button
            type="button"
            class="mc-switch-row"
            role="switch"
            aria-checked={endRoundWhenAllVoted}
            disabled={!ready}
            onclick={() => { endRoundWhenAllVoted = !endRoundWhenAllVoted; }}
          >
            <span>End round when everyone has voted</span>
            <span class="mc-switch" aria-hidden="true"><i></i></span>
          </button>
          <TieBreakerSetting bind:value={tieBreaker} disabled={!ready || busy} />
        </div>

        {#if createError}<p class="mc-error" role="alert">{createError}</p>{/if}

        <button type="submit" class="mc-launch" disabled={!ready || busy}>
          <span>{busy ? 'Creating room…' : 'Create room'}</span>
          <Icon name="arrow" size={30} class="mc-launch-arrow" />
        </button>
      </form>
    </section>
  </main>
</div>
