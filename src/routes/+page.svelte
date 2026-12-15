<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { randomAvatar } from '$lib/avatars';
  import { message, tournamentRequest } from '$lib/client';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import TrophyArt from '$lib/components/TrophyArt.svelte';
  import { DEFAULT_TIME_LIMIT_SECONDS } from '$lib/domain';

  let ready = $state(false);
  let code = $state('');
  let joinError = $state('');
  let exampleError = $state('');
  let busy = $state<'join' | 'example' | null>(null);

  onMount(() => {
    ready = true;
  });

  async function joinRoom(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    joinError = '';
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) {
      joinError = 'Enter the six-character room code.';
      return;
    }
    busy = 'join';
    try {
      await tournamentRequest(`/api/tournaments/${normalized}`);
      await goto(`/t/${normalized}`);
    } catch (error) {
      joinError = message(error);
    } finally {
      busy = null;
    }
  }

  async function launchExample() {
    if (busy) return;
    busy = 'example';
    exampleError = '';
    try {
      const created = await tournamentRequest('/api/tournaments', {
        name: 'Snack Showdown',
        entrants: [
          'Popcorn', 'Nachos', 'Fries', 'Pretzels',
          'Churros', 'Onion rings', 'Chips & guac', 'Tater tots'
        ],
        timeLimitSeconds: DEFAULT_TIME_LIMIT_SECONDS,
        endRoundWhenAllVoted: true,
        hostName: 'Host',
        hostAvatar: randomAvatar()
      });
      await goto(`/t/${created.code}`);
    } catch (error) {
      exampleError = message(error);
    } finally {
      busy = null;
    }
  }
</script>

<svelte:head>
  <title>Bracket Clash | Live Matchday Tournaments</title>
  <meta name="description" content="Create a live tournament room, share the code, let everyone sign in with an avatar, and vote one matchup at a time until a champion is crowned." />
</svelte:head>

<div class="mc-app">
  <AppHeader ctaHref="/create" ctaLabel="Host a room" />

  <main id="main" class="mc-split">
    <section class="mc-poster">
      <div class="mc-poster-dots" aria-hidden="true"></div>
      <div class="mc-meta">
        <span class="mc-meta-live"><i class="mc-dot"></i> Live tournament rooms</span>
        <span>Up to 64 contenders</span>
      </div>

      <h1 class="mc-poster-title">Settle it in the bracket.</h1>
      <p class="mc-poster-copy">
        Open a room with a joinable code, let participants sign in with shuffled avatars, configure your tournament settings, and start whenever you’re ready.
      </p>

      <div class="mc-poster-cup-wrap">
        <TrophyArt />
      </div>

      <div class="mc-poster-actions">
        <a class="mc-launch" href="/create">
          <span>Create a tournament</span>
          <Icon name="arrow" size={30} class="mc-launch-arrow" />
        </a>
        <button
          type="button"
          class="mc-btn mc-btn-paper"
          disabled={!ready || busy !== null}
          onclick={launchExample}
        >
          <Icon name="trophy" size={18} />
          <span>{busy === 'example' ? 'Opening Snack Showdown…' : 'Try Snack Showdown'}</span>
        </button>
      </div>
      {#if exampleError}
        <p class="mc-error" role="alert">{exampleError}</p>
      {/if}
    </section>

    <section class="mc-landing-right">
      <div class="mc-card" id="join">
        <div class="mc-card-head">
          <h2>Join a room</h2>
        </div>
        <p>Have a join code from your host? Enter it to sign in, pick your character, and join the lineup.</p>
        <form onsubmit={joinRoom} style="margin-top: 16px;">
          <label class="mc-label" for="home-join-code">Room code</label>
          <input
            id="home-join-code"
            class="mc-input mc-code-input"
            bind:value={code}
            disabled={!ready}
            maxlength="6"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            required
            placeholder="K7MX4P"
          />
          {#if joinError}<p class="mc-error" role="alert">{joinError}</p>{/if}
          <button
            type="submit"
            class="mc-launch"
            style="margin-top: 16px;"
            disabled={!ready || busy !== null}
          >
            <span>{busy === 'join' ? 'Finding room…' : 'Enter room'}</span>
            <Icon name="arrow" size={28} class="mc-launch-arrow" />
          </button>
        </form>
      </div>
    </section>
  </main>
</div>
