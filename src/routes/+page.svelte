<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { message, tournamentRequest } from '$lib/client';

  let ready = $state(false);
  onMount(() => { ready = true; });

  let name = $state('');
  let size = $state(4);
  let entrants = $state(Array<string>(16).fill(''));
  let code = $state('');
  let busy = $state<'create' | 'join' | 'example' | null>(null);
  let createError = $state('');
  let joinError = $state('');
  let exampleError = $state('');
  const endpoint = '/api/tournaments';

  async function create(example = false) {
    if (busy) return;
    busy = example ? 'example' : 'create';
    createError = '';
    exampleError = '';
    try {
      const tournament = await tournamentRequest(endpoint, example
        ? { name: 'The Snack Showdown', entrants: ['Popcorn', 'Pretzels', 'Nachos', 'Onion rings'] }
        : { name, entrants: entrants.slice(0, size) });
      await goto(`/t/${tournament.code}`);
    } catch (error) {
      if (example) exampleError = message(error);
      else createError = message(error);
    } finally {
      busy = null;
    }
  }

  async function join(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    joinError = '';
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) {
      joinError = 'Enter the six-character tournament code.';
      return;
    }
    busy = 'join';
    try {
      await tournamentRequest(`${endpoint}/${normalized}`);
      await goto(`/t/${normalized}`);
    } catch (error) {
      joinError = message(error);
    } finally {
      busy = null;
    }
  }
</script>

<svelte:head>
  <title>Bracket Clash | Tournament desk</title>
  <meta name="description" content="Set the bracket, share the code, and vote through to a champion." />
</svelte:head>

<main class="shell" id="main">
  <div class="mast">
    <p class="eyebrow">Tournament desk</p>
    <h1>Settle it in <span>the bracket.</span></h1>
    <p>Seed your contenders, share a code, and let the room vote through to a champion.</p>
  </div>

  <div class="workspace">
    <section class="panel" aria-labelledby="create-heading">
      <div class="panel-bar lime"><span class="eyebrow">Host desk</span><span>Setup</span></div>
      <div class="panel-body">
        <h2 id="create-heading">Create a tournament</h2>
        <form onsubmit={(event) => { event.preventDefault(); void create(); }}>
          <label for="tournament-name">Tournament name</label>
          <input id="tournament-name" bind:value={name} disabled={!ready} required maxlength="60" placeholder="e.g. The Friday Finals" />
          <fieldset>
            <legend>Bracket size</legend>
            <div class="size-picker">
              {#each [2, 4, 8, 16] as option}
                <label class="size-option">
                  <input type="radio" name="size" value={option} bind:group={size} disabled={!ready} />
                  <span>{option}</span>
                </label>
              {/each}
            </div>
          </fieldset>
          <fieldset>
            <legend>Entrants in seed order</legend>
            <p class="hint">Seeds 1 and 2 meet first, then 3 and 4, and so on.</p>
            <div class="seed-grid">
              {#each Array(size) as _, index (index)}
                <div class="seed">
                  <label for={'seed-' + index}>Seed {String(index + 1).padStart(2, '0')}</label>
                  <input id={'seed-' + index} bind:value={entrants[index]} disabled={!ready} required maxlength="40" placeholder="Entrant name" />
                </div>
              {/each}
            </div>
          </fieldset>
          {#if createError}<p class="error" role="alert">{createError}</p>{/if}
          <button class="lime" disabled={!ready || busy !== null}>{busy === 'create' ? 'Creating tournament…' : 'Create tournament'}</button>
        </form>
      </div>
    </section>

    <aside class="side-stack">
      <section class="panel" aria-labelledby="join-heading">
        <div class="panel-bar coral"><span class="eyebrow">Voter desk</span><span>Entry</span></div>
        <div class="panel-body">
          <h2 id="join-heading">Join a bracket</h2>
          <p>Use the code your host shared to open the current matchup.</p>
          <form onsubmit={join}>
            <label for="join-code">Tournament code</label>
            <input class="code-input" id="join-code" bind:value={code} disabled={!ready} maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="ABC123" />
            {#if joinError}<p class="error" role="alert">{joinError}</p>{/if}
            <button class="dark" disabled={!ready || busy !== null}>{busy === 'join' ? 'Joining…' : 'Join tournament'}</button>
          </form>
        </div>
      </section>
      <section class="panel sample" aria-labelledby="example-heading">
        <div class="panel-body">
          <p class="eyebrow">Practice bracket</p>
          <h2 id="example-heading">Try the Snack Showdown</h2>
          <p>Start an example with four sample entrants and zero votes. You’ll be the host.</p>
          {#if exampleError}<p class="error" role="alert">{exampleError}</p>{/if}
          <button type="button" disabled={!ready || busy !== null} onclick={() => create(true)}>{busy === 'example' ? 'Creating example…' : 'Create example tournament'}</button>
        </div>
      </section>
    </aside>
  </div>
</main>
