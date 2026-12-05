<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { onMount } from 'svelte';
  import { message, RequestFailure, tournamentRequest } from '$lib/client';
  import type { PublicTournament, Slot } from '$lib/domain';
  import type { PageProps } from './$types';

  let ready = $state(false);
  onMount(() => { ready = true; });

  let { data }: PageProps = $props();
  let update = $state<PublicTournament>();
  let receiptChannel: BroadcastChannel | undefined;
  let localVote = $state<{ code: string; match: number }>();
  let tournament = $derived(update?.code === data.tournament.code && update.version >= data.tournament.version
    ? update : data.tournament);
  let match = $derived(tournament.active === null ? undefined : tournament.matches[tournament.active]);
  let voted = $derived(match !== undefined && (data.voted.includes(match.id) ||
    (localVote?.code === tournament.code && localVote.match === match.id)));
  let rounds = $derived([...new Set(tournament.matches.map(({ round }) => round))]);
  let busy = $state(false);
  let problem = $state('');
  let copied = $state('');
  let connection = $state('Connecting');
  let activity = $state('');

  function endpoint(code: string) { return `/api/tournaments/${code}`; }

  function accept(snapshot: PublicTournament) {
    if (snapshot.code === tournament.code && snapshot.version >= tournament.version) update = snapshot;
  }

  $effect(() => {
    const code = data.tournament.code;
    connection = 'Connecting';
    const stream = new EventSource(`${endpoint(code)}/events`);
    stream.onmessage = (event) => {
      accept(JSON.parse(event.data));
      connection = 'Live';
    };
    stream.onerror = () => { connection = 'Reconnecting'; };
    return () => stream.close();
  });

  $effect(() => {
    const code = data.tournament.code;
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`bc-receipts:${code}`);
    receiptChannel = channel;
    channel.onmessage = (event) => {
      // The channel is room-scoped and carries only a match index, never an identity.
      // Verify receipts through the private loader, not public SSE or message claims.
      if (Number.isInteger(event.data?.match) && event.data.match === tournament.active) {
        void invalidateAll().catch(() => {});
      }
    };
    return () => { channel.close(); receiptChannel = undefined; };
  });

  async function act(kind: 'vote' | 'close' | 'advance', slot?: Slot) {
    if (busy || !match) return;
    const id = match.id;
    const code = tournament.code;
    busy = true;
    problem = '';
    activity = '';
    try {
      const snapshot = await tournamentRequest(`${endpoint(code)}/${kind === 'vote' ? 'vote' : 'host'}`,
        kind === 'vote' ? { match: id, slot } : { action: kind, match: id, winner: slot });
      accept(snapshot);
      if (kind === 'vote') {
        localVote = { code, match: id };
        receiptChannel?.postMessage({ match: id });
        activity = 'Vote recorded.';
      } else {
        activity = kind === 'close' ? 'Voting closed.' : 'Result confirmed.';
      }
    } catch (error) {
      problem = message(error);
      if (kind === 'vote' && error instanceof RequestFailure && error.status === 409) {
        // Recover an authoritative receipt even if a tab missed the broadcast.
        try { await invalidateAll(); } catch { /* Keep the original actionable error. */ }
        receiptChannel?.postMessage({ match: id });
      }
    } finally {
      busy = false;
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copied = 'Link copied.';
    } catch {
      copied = 'Share the code or copy the link from your address bar.';
    }
  }

  function roundName(round: number) {
    const remaining = rounds.length - round;
    return remaining === 1 ? 'Final' : remaining === 2 ? 'Semifinals' : remaining === 3 ? 'Quarterfinals' : 'Round of 16';
  }
</script>

<svelte:head><title>{tournament.name} | Bracket Clash</title></svelte:head>
<main class="shell" id="main">
  <div class="mast tournament-mast">
    <div>
      <p class="eyebrow">Tournament room {#if data.host}<span class="host-tag">Host</span>{/if}</p>
      <h1>{tournament.name}</h1>
    </div>
    <div class="share">
      <div><span class="eyebrow">Join code</span><strong>{tournament.code}</strong></div>
      <button type="button" disabled={!ready} onclick={copyLink}>Copy link</button>
      {#if copied}<p class="hint" role="status">{copied}</p>{/if}
    </div>
  </div>

  <div class="workspace match-workspace">
    <section class="panel" aria-labelledby="operate-heading">
      <div class="panel-bar lime"><h2 id="operate-heading" class="eyebrow">Live matchup</h2><span class="connection" data-live={connection === 'Live'}>{connection}</span></div>
      <div class="panel-body">
        {#if match}
          <div class="match-meta"><span class="eyebrow">{roundName(match.round)} / Match {match.id + 1} of {tournament.matches.length}</span><span class="status-tag">{match.status === 'open' ? 'Voting open' : 'Voting closed'}</span></div>
          <h3 class="match-title">Current matchup</h3>
          <p>{match.status === 'open' ? 'Cast one vote for the entrant you want to advance.' : 'The host will confirm who advances.'}</p>
          <div class="ballot">
            {#each [0, 1] as index}
              {@const slot = index as Slot}
              {@const total = match.counts[0] + match.counts[1]}
              {@const percent = total ? Math.round(match.counts[slot] / total * 100) : 0}
              <div class="contender">
                <div class="contender-label"><strong>{match.entrants[slot]}</strong><span data-testid={'count-' + slot}>{match.counts[slot]} {match.counts[slot] === 1 ? 'vote' : 'votes'}</span></div>
                <div class="meter" aria-hidden="true"><span style:width={percent + '%'}></span></div>
                {#if match.status === 'open'}
                  <button class={slot === 0 ? 'lime' : 'coral'} type="button" disabled={!ready || busy || voted} onclick={() => act('vote', slot)}>Vote for {match.entrants[slot]}</button>
                {/if}
              </div>
            {/each}
          </div>
          {#if voted}<p class="receipt">This browser voted in this matchup.</p>{/if}
          <p class="hint">Votes are limited per browser. Clearing cookies or using another browser can bypass that limit.</p>
          {#if data.host}
            <div class="host-controls">
              <p class="eyebrow">Host controls</p>
              {#if match.status === 'open'}
                <button type="button" class="dark" disabled={!ready || busy} onclick={() => act('close')}>Close voting</button>
              {:else if match.counts[0] === match.counts[1]}
                <p>{match.counts[0] === 0 ? 'No votes were cast. Choose the entrant who advances.' : 'The vote is tied. Choose the entrant who advances.'}</p>
                <div class="host-actions">
                  <button type="button" disabled={!ready || busy} onclick={() => act('advance', 0)}>Advance {match.entrants[0]}</button>
                  <button type="button" disabled={!ready || busy} onclick={() => act('advance', 1)}>Advance {match.entrants[1]}</button>
                </div>
              {:else}
                <button type="button" class="dark" disabled={!ready || busy} onclick={() => act('advance')}>Advance {match.entrants[match.counts[0] > match.counts[1] ? 0 : 1]}</button>
              {/if}
            </div>
          {/if}
        {:else}
          <div class="champion">
            <p class="eyebrow">Tournament complete</p>
            <h3>Champion</h3>
            <strong>{tournament.champion}</strong>
          </div>
        {/if}
        {#if problem}<p class="error" role="alert">{problem}</p>{/if}
        <div class="sr-only" role="status">{busy ? 'Submitting…' : activity}</div>
      </div>
    </section>

    <section class="panel monitor" aria-labelledby="monitor-heading">
      <div class="panel-bar coral"><h2 id="monitor-heading" class="eyebrow">Tournament bracket</h2><span>Full bracket</span></div>
      <div class="panel-body">
        {#each rounds as round}
          <div class="bracket-round">
            <h3>{roundName(round)}</h3>
            <ol>
              {#each tournament.matches.filter((item) => item.round === round) as item (item.id)}
                <li class:current={item.id === tournament.active}>
                  <div class="eyebrow fixture-label"><span>Match {item.id + 1}</span>
                    <span>{item.status === 'complete' ? 'Complete' : item.id === tournament.active ? 'Current' : 'Upcoming'}</span>
                  </div>
                  {#each item.entrants as entrant, index}
                    <div class="fixture-entrant" class:winner={index === item.winner}>
                      <span>{entrant ?? 'To be decided'}{index === item.winner ? ' (winner)' : ''}</span>
                      {#if item.status !== 'pending'}<span>{item.counts[index]}</span>{/if}
                    </div>
                  {/each}
                </li>
              {/each}
            </ol>
          </div>
        {/each}
      </div>
    </section>
  </div>
</main>
