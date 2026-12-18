<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { message, tournamentRequest } from '$lib/client';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import Icon from '$lib/components/Icon.svelte';

  let ready = $state(false);
  let code = $state('');
  let joinError = $state('');
  let busy = $state(false);

  onMount(() => {
    ready = true;
  });

  async function join(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    joinError = '';
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) {
      joinError = 'Enter the six-character room code.';
      return;
    }
    busy = true;
    try {
      await tournamentRequest(`/api/tournaments/${normalized}`);
      await goto(`/t/${normalized}`);
    } catch (error) {
      joinError = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Join a room | Bracket Clash</title>
  <meta name="description" content="Enter a six-character room code to sign in with an avatar and join a live Bracket Clash tournament." />
  <meta property="og:title" content="Join a room | Bracket Clash" />
  <meta property="og:description" content="Enter a six-character room code to sign in with an avatar and join a live Bracket Clash tournament." />
</svelte:head>

<div class="mc-app">
  <AppHeader ctaHref="/create" ctaLabel="Host a room" />

  <main id="main" class="mc-sheet-stage">
    <section class="mc-sheet" aria-labelledby="join-heading">
      <div class="mc-sheet-head">
        <div>
          <h1 id="join-heading">Join a room</h1>
        </div>
        <a class="mc-exit-btn" href="/" aria-label="Back to home" title="Back to home">
          <Icon name="close" size={20} />
        </a>
      </div>

      <p style="margin-bottom: 20px;">
        Enter the six-character code from your host to sign in, pick your character, and join the lineup.
      </p>

      <form onsubmit={join}>
        <label class="mc-label" for="join-code">Room code</label>
        <input
          id="join-code"
          class="mc-input mc-code-input"
          bind:value={code}
          disabled={!ready || busy}
          maxlength="6"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          required
          placeholder="K7MX4P"
        />
        {#if joinError}<p class="mc-error" role="alert">{joinError}</p>{/if}
        <button type="submit" class="mc-launch" style="margin-top: 20px;" disabled={!ready || busy}>
          <span>{busy ? 'Joining…' : 'Join room'}</span>
          <Icon name="arrow" size={28} class="mc-launch-arrow" />
        </button>
      </form>
    </section>
  </main>
</div>
