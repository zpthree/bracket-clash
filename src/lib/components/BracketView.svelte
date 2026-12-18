<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { isByeMatch, type PublicTournament } from '$lib/domain';

  type PublicMatch = PublicTournament['matches'][number];

  let { tournament, layout = 'auto', status }: {
    tournament: PublicTournament;
    layout?: 'auto' | 'linear';
    status: Snippet;
  } = $props();

  let viewport: HTMLDivElement;
  let canvas: HTMLDivElement;
  let zoom = $state(100);
  const minZoom = 5;
  const maxZoom = 200;

  let pan = $state<{ id: number; x: number; y: number } | null>(null);
  let canPan = $state(false);

  $effect(() => {
    const observer = new ResizeObserver(() => {
      canPan = viewport.scrollWidth > viewport.clientWidth || viewport.scrollHeight > viewport.clientHeight;
    });
    observer.observe(viewport);
    observer.observe(canvas);
    return () => observer.disconnect();
  });

  function startPan(event: PointerEvent) {
    // Touchscreens use the browser's native two-axis scrolling and momentum.
    if (!canPan || event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return;
    viewport.setPointerCapture(event.pointerId);
    pan = { id: event.pointerId, x: event.clientX + viewport.scrollLeft, y: event.clientY + viewport.scrollTop };
  }

  function movePan(event: PointerEvent) {
    if (pan?.id !== event.pointerId) return;
    viewport.scrollLeft = pan.x - event.clientX;
    viewport.scrollTop = pan.y - event.clientY;
  }

  async function setZoom(percent: number) {
    // Preserve the point in the middle of the viewport as the tree scales.
    const x = (viewport.scrollLeft + viewport.clientWidth / 2 - canvas.offsetLeft) / zoom;
    const y = (viewport.scrollTop + viewport.clientHeight / 2 - canvas.offsetTop) / zoom;
    zoom = Math.max(minZoom, Math.min(maxZoom, percent));
    await tick();
    viewport.scrollLeft = canvas.offsetLeft + x * zoom - viewport.clientWidth / 2;
    viewport.scrollTop = canvas.offsetTop + y * zoom - viewport.clientHeight / 2;
  }

  async function fitBracket() {
    const availableHeight = parseFloat(getComputedStyle(viewport).maxHeight);
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min((viewport.clientWidth - 16) / bounds.width, (availableHeight - 24) / bounds.height);
    await setZoom(Math.min(100, Math.floor(zoom * scale)));

    // Borders can round up to whole pixels across many rows at small scales.
    while (zoom > minZoom && (viewport.scrollHeight > viewport.clientHeight || viewport.scrollWidth > viewport.clientWidth)) {
      await setZoom(zoom - 1);
    }
  }

  let rounds = $derived([...new Set(tournament.matches.map(({ round }) => round))]);
  let totalRounds = $derived(rounds.length);
  let firstRoundCount = $derived(tournament.matches.filter((m) => m.round === 0).length);
  let bracketSize = $derived(firstRoundCount * 2);
  let symmetric = $derived(layout !== 'linear' && bracketSize >= 8);
  let compact = $derived(bracketSize >= 32);

  let sideFirstRoundCount = $derived(symmetric ? firstRoundCount / 2 : firstRoundCount);
  let wingRounds = $derived(rounds.slice(0, -1));
  let finalMatch = $derived(tournament.matches[tournament.matches.length - 1]);

  function roundName(round: number) {
    const remaining = totalRounds - round;
    return remaining === 1 ? 'Final'
      : remaining === 2 ? 'Semifinals'
      : remaining === 3 ? 'Quarterfinals'
      : `Round of ${1 << remaining}`;
  }

  function halfMatches(round: number, side: 'left' | 'right'): PublicMatch[] {
    const all = tournament.matches.filter((m) => m.round === round);
    const mid = all.length / 2;
    return side === 'left' ? all.slice(0, mid) : all.slice(mid);
  }
</script>

{#snippet matchCard(item: PublicMatch, hasPrev: boolean, prevSide: 'left' | 'right' | 'both' | 'none')}
  {@const bye = isByeMatch(item)}
  {@const current = item.id === tournament.active}
  <article
    class="bracket-card"
    class:has-prev-left={hasPrev && (prevSide === 'left' || prevSide === 'both')}
    class:has-prev-right={hasPrev && (prevSide === 'right' || prevSide === 'both')}
    class:current
    class:bye
    class:complete={item.status === 'complete' && !bye}
  >
    <div class="bracket-card-head">
      <span>Match {item.id + 1}</span>
      <span>
        {#if bye}
          Bye
        {:else if current}
          {item.status === 'revealing' ? 'Winner' : item.status === 'closed' ? 'Closed' : 'Open'}
        {:else if item.status === 'complete'}
          Done
        {:else}
          Next
        {/if}
      </span>
    </div>
    {#each item.entrants as entrant, slotIndex}
      {@const isByeSlot = bye && slotIndex === 1}
      {@const isWinner = item.winner === slotIndex}
      <div
        class="bracket-row"
        class:winner={isWinner}
        class:bye-slot={isByeSlot}
        class:tbd={!entrant && !isByeSlot}
      >
        <span class="bracket-name">
          {#if isByeSlot}
            BYE
          {:else}
            {entrant ?? 'TBD'}
          {/if}
        </span>
        {#if !bye && item.counts !== null}
          <span class="bracket-score">{item.counts[slotIndex]}</span>
        {/if}
      </div>
    {/each}
  </article>
{/snippet}

<div class="bracket-toolbar">
  {@render status()}
  <div class="bracket-zoom" role="group" aria-label="Bracket zoom">
    <button type="button" aria-label="Zoom out" disabled={zoom <= minZoom} onclick={() => setZoom(zoom - 10)}>−</button>
    <button type="button" aria-label="Reset zoom" title="Reset zoom" onclick={() => setZoom(100)}>{zoom}%</button>
    <button type="button" aria-label="Zoom in" disabled={zoom >= maxZoom} onclick={() => setZoom(zoom + 10)}>+</button>
    <button type="button" aria-label="Fit bracket" onclick={fitBracket}>Fit</button>
  </div>
</div>

<div
  class="bracket-scroll"
  class:pannable={canPan}
  class:panning={pan !== null}
  role="region"
  aria-label="Tournament bracket"
  bind:this={viewport}
  onpointerdown={startPan}
  onpointermove={movePan}
  onlostpointercapture={() => { pan = null; }}
>
  <div class="bracket-canvas" bind:this={canvas}>
    <div style:zoom={zoom / 100}>
      {@render tree()}
    </div>
  </div>
</div>

{#snippet tree()}
  {#if symmetric}
    <div
      class="bracket-tree bracket-symmetric"
      class:bracket-compact={compact}
      style:--side-first-round-count={sideFirstRoundCount}
    >
      {#each wingRounds as round, roundIndex}
        {@const sideMatches = halfMatches(round, 'left')}
        {@const isSemi = roundIndex === wingRounds.length - 1}
        <div class="bracket-col">
          <div class="bracket-col-head">
            <h3>{roundName(round)}</h3>
          </div>
          <div class="bracket-col-matches">
            {#each sideMatches as item, matchIndex (item.id)}
              <div
                class="bracket-slot"
                class:out-right={true}
                class:pair-top={!isSemi && matchIndex % 2 === 0}
                class:pair-bottom={!isSemi && matchIndex % 2 === 1}
              >
                {@render matchCard(item, roundIndex > 0, 'left')}
              </div>
            {/each}
          </div>
        </div>
      {/each}

      <div class="bracket-col bracket-col-center">
        <div class="bracket-col-head">
          <h3>Final</h3>
        </div>
        <div class="bracket-col-matches">
          <div class="bracket-slot bracket-center-slot">
            <div class="bracket-center-anchor">
              <div class="bracket-champion-float">
                <div class="bracket-champion bracket-champion-top" class:crowned={tournament.champion !== null}>
                  <span class="bracket-champion-label">{tournament.champion ? 'Champion' : 'Champion TBD'}</span>
                  <strong>{tournament.champion ?? 'TBD'}</strong>
                </div>
                <div class="bracket-champion-stem" aria-hidden="true"></div>
              </div>
              {@render matchCard(finalMatch, true, 'both')}
            </div>
          </div>
        </div>
      </div>

      {#each [...wingRounds].reverse() as round, revIndex}
        {@const roundIndex = wingRounds.length - 1 - revIndex}
        {@const sideMatches = halfMatches(round, 'right')}
        {@const isSemi = roundIndex === wingRounds.length - 1}
        <div class="bracket-col">
          <div class="bracket-col-head">
            <h3>{roundName(round)}</h3>
          </div>
          <div class="bracket-col-matches">
            {#each sideMatches as item, matchIndex (item.id)}
              <div
                class="bracket-slot"
                class:out-left={true}
                class:pair-top-left={!isSemi && matchIndex % 2 === 0}
                class:pair-bottom-left={!isSemi && matchIndex % 2 === 1}
              >
                {@render matchCard(item, roundIndex > 0, 'right')}
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="bracket-tree" style:--side-first-round-count={firstRoundCount}>
      {#each rounds as round, roundIndex}
        {@const roundMatches = tournament.matches.filter((m) => m.round === round)}
        {@const isLastRound = roundIndex === rounds.length - 1}
        <div class="bracket-col">
          <div class="bracket-col-head">
            <h3>{roundName(round)}</h3>
          </div>
          <div class="bracket-col-matches">
            {#each roundMatches as item, matchIndex (item.id)}
              <div
                class="bracket-slot"
                class:out-right={true}
                class:pair-top={!isLastRound && matchIndex % 2 === 0}
                class:pair-bottom={!isLastRound && matchIndex % 2 === 1}
              >
                {@render matchCard(item, roundIndex > 0, 'left')}
              </div>
            {/each}
          </div>
        </div>
      {/each}

      <div class="bracket-col bracket-col-champion">
        <div class="bracket-col-head">
          <h3>Champion</h3>
        </div>
        <div class="bracket-col-matches">
          <div class="bracket-slot">
            <div class="bracket-champion bracket-champion-side" class:crowned={tournament.champion !== null}>
              <span class="bracket-champion-label">{tournament.champion ? 'Winner' : 'Pending'}</span>
              <strong>{tournament.champion ?? 'TBD'}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  {/if}
{/snippet}
