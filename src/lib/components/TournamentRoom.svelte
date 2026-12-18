<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { randomAvatar, type Avatar } from '$lib/avatars';
  import {
    jsonRequest,
    message,
    RequestFailure,
    tournamentRequest,
    type JoinResponse,
    type ParticipantsPage
  } from '$lib/client';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import AvatarIcon from '$lib/components/AvatarIcon.svelte';
  import AvatarPicker from '$lib/components/AvatarPicker.svelte';
  import BracketView from '$lib/components/BracketView.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import Select from '$lib/components/Select.svelte';
  import TieBreakerSetting from '$lib/components/TieBreakerSetting.svelte';
  import TrophyArt from '$lib/components/TrophyArt.svelte';
  import {
    DEFAULT_TIE_BREAKER,
    DEFAULT_TIME_LIMIT_SECONDS,
    MAX_TIME_LIMIT_SECONDS,
    MIN_TIME_LIMIT_SECONDS,
    REVEAL_DURATION_SECONDS,
    roundLabel,
    type PublicParticipant,
    type PublicTournament,
    type Slot,
    type TieBreaker
  } from '$lib/domain';
  import { playCue } from '$lib/sound';
  import type { DemoRoom } from '$lib/demo';

  let ready = $state(false);
  let now = $state(Date.now());

  let { data, demo, onReplay }: {
    data: { tournament: PublicTournament; host: boolean; me: PublicParticipant | null; voted: number[] };
    demo?: DemoRoom;
    onReplay?: () => void;
  } = $props();
  let roomCode = $derived(data.tournament.code);
  let update = $state<PublicTournament>();
  let localMe = $state<PublicParticipant | null | undefined>(undefined);
  let receiptChannel: BroadcastChannel | undefined;
  let localVote = $state<{ code: string; match: number; slot: Slot }>();

  let overlay = $state<'none' | 'bracket' | 'settings'>(
    page.url.searchParams.get('view') === 'bracket' ? 'bracket' : 'none'
  );
  let editProfileOpen = $state(false);

  // Join / Sign-in form state
  let joinName = $state('');
  let joinAvatar = $state<Avatar>({ shape: 0, color: 0 });
  let joinBusy = $state(false);
  let joinError = $state('');

  // Edit profile modal state
  let profileName = $state('');
  let profileAvatar = $state<Avatar>({ shape: 0, color: 0 });
  let profileBusy = $state(false);
  let profileError = $state('');

  // Tournament settings editor state
  let draftTimerMode = $state<'none' | 'preset' | 'custom'>('preset');
  let draftSeconds = $state<number>(DEFAULT_TIME_LIMIT_SECONDS);
  let draftEndWhenAllVoted = $state(false);
  let draftTieBreaker = $state<TieBreaker>(DEFAULT_TIE_BREAKER);
  let settingsError = $state('');

  // Large-room lineup search & pagination state
  let rosterQuery = $state('');
  let extraParticipants = $state<PublicParticipant[]>([]);
  let searchResults = $state<ParticipantsPage | null>(null);
  let loadingRoster = $state(false);

  let busy = $state(false);
  let problem = $state('');
  let copied = $state('');
  let liveConnection = $state('Connecting');
  let connection = $derived(demo ? 'Demo' : liveConnection);
  let activity = $state('');

  const timerOptions = [15, 30, 60, 90, 120, 300];
  const timerSelectOptions = [
    { value: 'none', label: 'No time limit' },
    ...timerOptions.map((sec) => ({ value: String(sec), label: `${sec} sec` })),
    { value: 'custom', label: 'Custom…' }
  ];

  onMount(() => {
    ready = true;
    joinAvatar = randomAvatar();
    if (demo) joinName = 'Guest';
    const tick = setInterval(() => {
      now = Date.now();
      const snapshot = demo?.tick(now);
      if (snapshot) accept(snapshot);
    }, 250);
    return () => clearInterval(tick);
  });

  let tournament = $derived(
    update?.code === data.tournament.code && update.version >= data.tournament.version
      ? update
      : data.tournament
  );

  let me = $derived(localMe !== undefined ? localMe : data.me);
  let bracketLayout = $derived<'auto' | 'linear'>(
    page.url.searchParams.get('layout') === 'linear' ? 'linear' : 'auto'
  );

  let rounds = $derived([...new Set(tournament.matches.map(({ round }) => round))]);
  let totalRounds = $derived(rounds.length);
  let contenderCount = $derived(
    tournament.matches
      .filter((m) => m.round === 0)
      .reduce((sum, m) => sum + (m.entrants[0] ? 1 : 0) + (m.entrants[1] ? 1 : 0), 0)
  );

  let match = $derived(tournament.active === null ? undefined : tournament.matches[tournament.active]);
  let voted = $derived(
    match !== undefined &&
      (data.voted.includes(match.id) ||
        (localVote?.code === tournament.code && localVote.match === match.id))
  );
  let pickedSlot = $derived(
    match !== undefined && localVote?.code === tournament.code && localVote.match === match.id
      ? localVote.slot
      : null
  );

  let remainingMs = $derived(
    match && (match.status === 'open' || match.status === 'revealing') && typeof match.endsAt === 'number'
      ? Math.max(0, match.endsAt - now)
      : null
  );
  let activeTimerLimit = $derived(
    match?.status === 'revealing' ? REVEAL_DURATION_SECONDS : tournament.timeLimitSeconds
  );
  let remainingSeconds = $derived(
    remainingMs === null
      ? null
      : activeTimerLimit
        ? Math.min(activeTimerLimit, Math.ceil(remainingMs / 1000))
        : Math.ceil(remainingMs / 1000)
  );
  let remainingPercent = $derived(
    remainingMs !== null && activeTimerLimit
      ? Math.min(100, Math.max(0, (remainingMs / (activeTimerLimit * 1000)) * 100))
      : 0
  );

  let hostName = $derived(
    tournament.participants.find((entry) => entry.isHost)?.name ?? 'the host'
  );

  let displayedParticipants = $derived.by(() => {
    if (rosterQuery.trim() && searchResults) return searchResults.items;
    if (extraParticipants.length === 0) return tournament.participants;
    const byIndex = new Map<number, PublicParticipant>();
    for (const entry of tournament.participants) byIndex.set(entry.index, entry);
    for (const entry of extraParticipants) byIndex.set(entry.index, entry);
    return [...byIndex.values()].sort((a, b) => a.index - b.index);
  });

  function endpoint(code: string) {
    return `/api/tournaments/${code}`;
  }

  function accept(snapshot: PublicTournament) {
    if (snapshot.code === tournament.code && snapshot.version >= tournament.version) {
      const prevPhase = tournament.phase;
      const prevMatchStatus = tournament.active !== null ? tournament.matches[tournament.active]?.status : null;
      const nextMatchStatus = snapshot.active !== null ? snapshot.matches[snapshot.active]?.status : null;
      if (demo && snapshot.active !== tournament.active && overlay === 'none') {
        window.scrollTo(0, 0);
      }
      update = snapshot;
      if (prevPhase === 'lobby' && snapshot.phase === 'live') {
        playCue('start');
      } else if (prevMatchStatus !== 'revealing' && nextMatchStatus === 'revealing') {
        playCue('reveal');
      } else if (prevPhase !== 'complete' && snapshot.phase === 'complete') {
        playCue('win');
      }
    }
  }

  $effect(() => {
    if (demo) return;
    const code = roomCode;
    liveConnection = 'Connecting';
    const stream = new EventSource(`${endpoint(code)}/events`);
    stream.onmessage = (event) => {
      accept(JSON.parse(event.data));
      liveConnection = 'Live';
    };
    stream.onerror = () => {
      liveConnection = 'Reconnecting';
    };
    return () => stream.close();
  });

  $effect(() => {
    const code = roomCode;
    if (demo || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`bc-receipts:${code}`);
    receiptChannel = channel;
    channel.onmessage = (event) => {
      if (Number.isInteger(event.data?.match) && event.data.match === tournament.active) {
        void invalidateAll().catch(() => {});
      }
    };
    return () => {
      channel.close();
      receiptChannel = undefined;
    };
  });

  function openSettings() {
    settingsError = '';
    if (tournament.timeLimitSeconds === null) {
      draftTimerMode = 'none';
      draftSeconds = DEFAULT_TIME_LIMIT_SECONDS;
    } else if (timerOptions.includes(tournament.timeLimitSeconds)) {
      draftTimerMode = 'preset';
      draftSeconds = tournament.timeLimitSeconds;
    } else {
      draftTimerMode = 'custom';
      draftSeconds = tournament.timeLimitSeconds;
    }
    draftEndWhenAllVoted = Boolean(tournament.endRoundWhenAllVoted);
    draftTieBreaker = tournament.tieBreaker;
    overlay = 'settings';
  }

  function openProfileEditor() {
    if (!me) return;
    profileName = me.name;
    profileAvatar = { ...me.avatar };
    profileError = '';
    editProfileOpen = true;
  }

  async function submitJoin(event: SubmitEvent) {
    event.preventDefault();
    if (joinBusy) return;
    joinBusy = true;
    joinError = '';
    try {
      const result = demo
        ? demo.join(joinName, { ...joinAvatar })
        : await jsonRequest<JoinResponse>(`${endpoint(tournament.code)}/join`, {
            name: joinName,
            avatar: joinAvatar
          });
      localMe = result.me;
      accept(result.tournament);
      playCue('join');
    } catch (error) {
      joinError = message(error);
    } finally {
      joinBusy = false;
    }
  }

  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    if (profileBusy) return;
    profileBusy = true;
    profileError = '';
    try {
      const result = demo
        ? demo.join(profileName, { ...profileAvatar })
        : await jsonRequest<JoinResponse>(`${endpoint(tournament.code)}/join`, {
            name: profileName,
            avatar: profileAvatar
          });
      localMe = result.me;
      accept(result.tournament);
      editProfileOpen = false;
      playCue('tap');
    } catch (error) {
      profileError = message(error);
    } finally {
      profileBusy = false;
    }
  }

  async function startRoom() {
    if (busy) return;
    busy = true;
    problem = '';
    activity = '';
    try {
      const snapshot = await tournamentRequest(`${endpoint(tournament.code)}/host`, { action: 'start' });
      accept(snapshot);
      overlay = 'none';
      activity = 'Tournament started.';
      playCue('start');
    } catch (error) {
      problem = message(error);
    } finally {
      busy = false;
    }
  }

  async function saveSettings(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    settingsError = '';
    try {
      const timeLimitSeconds = draftTimerMode === 'none' ? null : Number(draftSeconds);
      const snapshot = await tournamentRequest(`${endpoint(tournament.code)}/host`, {
        action: 'settings',
        timeLimitSeconds,
        endRoundWhenAllVoted: draftEndWhenAllVoted,
        tieBreaker: draftTieBreaker
      });
      accept(snapshot);
      overlay = 'none';
      activity = 'Tournament settings saved.';
      playCue('tap');
    } catch (error) {
      settingsError = message(error);
    } finally {
      busy = false;
    }
  }

  async function act(kind: 'vote' | 'close' | 'advance' | 'next', slot?: Slot) {
    if (busy || !match) return;
    const id = match.id;
    const code = tournament.code;
    busy = true;
    problem = '';
    activity = '';
    try {
      if (kind === 'vote') {
        if (slot === undefined) return;
        const snapshot = demo
          ? demo.vote(id, slot)
          : await tournamentRequest(`${endpoint(code)}/vote`, { match: id, slot });
        accept(snapshot);
        localVote = { code, match: id, slot };
        receiptChannel?.postMessage({ match: id });
        activity = 'Vote recorded.';
        playCue('vote');
      } else {
        accept(await tournamentRequest(`${endpoint(code)}/host`, { action: kind, match: id, winner: slot }));
        activity = kind === 'close' ? 'Voting closed.' : kind === 'next' ? 'Moved to next matchup.' : 'Winner revealed.';
        playCue(kind === 'advance' ? 'reveal' : 'tap');
      }
    } catch (error) {
      problem = message(error);
      if (kind === 'vote' && error instanceof RequestFailure && error.status === 409) {
        try {
          await invalidateAll();
        } catch {
          /* Keep actionable error. */
        }
        receiptChannel?.postMessage({ match: id });
      }
    } finally {
      busy = false;
    }
  }

  async function loadMoreParticipants() {
    if (loadingRoster) return;
    loadingRoster = true;
    try {
      const offset = displayedParticipants.length;
      const pageData = await jsonRequest<ParticipantsPage>(
        `${endpoint(tournament.code)}/participants?offset=${offset}&limit=60`
      );
      extraParticipants = [...extraParticipants, ...pageData.items];
    } catch {
      // Ignore transient pagination errors.
    } finally {
      loadingRoster = false;
    }
  }

  async function searchLineup() {
    const q = rosterQuery.trim();
    if (!q) {
      searchResults = null;
      return;
    }
    loadingRoster = true;
    try {
      searchResults = await jsonRequest<ParticipantsPage>(
        `${endpoint(tournament.code)}/participants?q=${encodeURIComponent(q)}&limit=60`
      );
    } catch {
      searchResults = null;
    } finally {
      loadingRoster = false;
    }
  }

  async function copyRoomCode() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      await navigator.clipboard.writeText(url.toString());
      copied = 'Room link copied!';
      playCue('tap');
      setTimeout(() => { copied = ''; }, 2400);
    } catch {
      copied = `Share code ${tournament.code}`;
    }
  }

  function formatTimer(seconds: number) {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function formatCountBadge(n: number) {
    return n < 10 ? `0${n}` : n.toLocaleString();
  }

  function earlyFinishSummary(): string {
    return tournament.endRoundWhenAllVoted ? 'Ends when all vote' : 'Ends on timer / host';
  }
</script>

{#snippet votingStatus()}
  <span
    class="mc-live-chip"
    role="status"
    data-live={match?.status === 'open' && (demo !== undefined || connection === 'Live')}
    title={demo ? 'Demo' : connection}
  >
    <i class="mc-dot" aria-hidden="true"></i>
    {tournament.phase === 'lobby' ? 'Lobby' : tournament.phase === 'complete' ? 'Complete' : match?.status === 'open' ? 'Voting open' : 'Voting closed'}
  </span>
{/snippet}

<svelte:head>
  <title>{tournament.name} | Bracket Clash</title>
  <meta
    name="description"
    content="Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins."
  />
  <meta property="og:title" content="{tournament.name} | Bracket Clash" />
  <meta
    property="og:description"
    content="Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins."
  />
</svelte:head>

<div class="mc-app" class:mc-practice={demo !== undefined}>
  <AppHeader
    {me}
    navHref={demo && me ? '/' : ''}
    navLabel={demo ? 'Exit demo' : ''}
    isHost={data.host}
    onEditProfile={me ? openProfileEditor : undefined}
    ctaHref={demo ? '/' : '/create'}
    ctaLabel={demo ? 'Exit demo' : 'Host a room'}
  />

  {#if !me}
    <!-- ==================== JOIN / SIGN-IN GATE ==================== -->
    <main id="main" class="mc-sheet-stage">
      <section class="mc-sheet" aria-labelledby="join-room-heading">
        <div class="mc-sheet-head">
          <div>
            {#if demo}<span class="mc-kicker">Demo · Four contenders</span>{/if}
            <h1 id="join-room-heading">{demo ? tournament.name : 'Join the room'}</h1>
          </div>
          <a class="mc-exit-btn" href="/" aria-label="Leave room" title="Leave room">
            <Icon name="close" size={20} />
          </a>
        </div>

        <form onsubmit={submitJoin}>
          <div class="mc-join-grid">
            <AvatarPicker bind:avatar={joinAvatar} disabled={!ready || joinBusy} />

            <div class="mc-join-fields">
              {#if demo}
                <div>
                  <div class="mc-home-crowd" aria-hidden="true">
                    {#each tournament.participants as person}
                      <AvatarIcon avatar={person.avatar} size={42} />
                    {/each}
                  </div>
                  <p>Four simulated players are waiting. Join as the fifth player and cast the last vote in each matchup.</p>
                </div>
              {:else}
                <div>
                  <span class="mc-label">Room code</span>
                  <div class="mc-code-display">{tournament.code}</div>
                </div>
              {/if}

              <div>
                <label class="mc-label" for="join-display-name">Display name</label>
                <input
                  id="join-display-name"
                  class="mc-input"
                  bind:value={joinName}
                  disabled={!ready || joinBusy}
                  required
                  maxlength="24"
                  autocomplete="off"
                  placeholder="Your name"
                />
              </div>
            </div>
          </div>

          {#if joinError}<p class="mc-error" role="alert">{joinError}</p>{/if}

          <button type="submit" class="mc-launch" disabled={!ready || joinBusy}>
            <span>{demo ? 'Join demo' : joinBusy ? 'Signing in…' : 'Sign in & join'}</span>
            <Icon name="arrow" size={30} class="mc-launch-arrow" />
          </button>
        </form>
      </section>
    </main>

  {:else if overlay === 'settings' && data.host}
    <!-- ==================== TOURNAMENT SETTINGS SHEET ==================== -->
    <main id="main" class="mc-sheet-stage">
      <section class="mc-sheet" aria-labelledby="settings-heading">
        <div class="mc-sheet-head">
          <div>
            <h1 id="settings-heading">Tournament settings</h1>
          </div>
          <button
            type="button"
            class="mc-exit-btn"
            onclick={() => { overlay = 'none'; }}
            aria-label="Close settings"
            title="Close settings"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <form onsubmit={saveSettings}>
          <div class="mc-limit-row">
            <Icon name="clock" size={22} />
            <label class="mc-label" for="settings-timer-select" style="margin: 0;">Matchup timer</label>
            <Select
              id="settings-timer-select"
              ariaLabel="Matchup timer"
              options={timerSelectOptions}
              value={draftTimerMode === 'none' ? 'none' : draftTimerMode === 'custom' ? 'custom' : String(draftSeconds)}
              disabled={!ready || busy}
              onchange={(v) => {
                if (v === 'none') {
                  draftTimerMode = 'none';
                } else if (v === 'custom') {
                  draftTimerMode = 'custom';
                } else {
                  draftTimerMode = 'preset';
                  draftSeconds = Number(v);
                }
              }}
            />
          </div>

          {#if draftTimerMode === 'custom'}
            <div style="margin-top: 14px;">
              <label class="mc-label" for="settings-custom-seconds">Custom limit (seconds)</label>
              <input
                id="settings-custom-seconds"
                class="mc-input"
                type="number"
                min={MIN_TIME_LIMIT_SECONDS}
                max={MAX_TIME_LIMIT_SECONDS}
                step="1"
                bind:value={draftSeconds}
                disabled={!ready || busy}
                required
              />
            </div>
          {/if}

          <div class="mc-setting-heading">Voting rules</div>
          <div class="mc-switch-list">
            <button
              type="button"
              class="mc-switch-row"
              role="switch"
              aria-checked={draftEndWhenAllVoted}
              disabled={!ready || busy}
              onclick={() => { draftEndWhenAllVoted = !draftEndWhenAllVoted; }}
            >
              <span>End round when everyone has voted</span>
              <span class="mc-switch" aria-hidden="true"><i></i></span>
            </button>
            <TieBreakerSetting bind:value={draftTieBreaker} disabled={!ready || busy} />
            {#if match?.status === 'closed' && match.counts && match.counts[0] === match.counts[1] && draftTieBreaker === 'random'}
              <p class="mc-status-note">Saving will break the current tie at random.</p>
            {/if}
          </div>

          {#if settingsError}<p class="mc-error" role="alert">{settingsError}</p>{/if}

          <button type="submit" class="mc-launch" disabled={!ready || busy}>
            <span>{busy ? 'Saving…' : 'Save settings'}</span>
            <Icon name="tick" size={28} class="mc-launch-arrow" />
          </button>
        </form>
      </section>
    </main>

  {:else if overlay === 'bracket'}
    <!-- ==================== FULL BRACKET SHEET ==================== -->
    <main id="main" class="mc-sheet-stage mc-bracket-stage">
      <section class="mc-sheet mc-sheet-bracket" aria-labelledby="bracket-heading">
        <div class="mc-sheet-head">
          <div>
            <h1 id="bracket-heading">Tournament bracket</h1>
          </div>
          <div class="mc-sheet-actions">
            <button
              type="button"
              class="mc-btn mc-btn-amber"
              onclick={() => { overlay = 'none'; }}
            >
              <span>
                {tournament.phase === 'lobby'
                  ? 'Back to lobby'
                  : tournament.phase === 'live'
                    ? 'Back to voting'
                    : 'View champion'}
              </span>
            </button>
          </div>
        </div>

        <BracketView {tournament} layout={bracketLayout} status={votingStatus} />
      </section>
    </main>

  {:else if tournament.phase === 'lobby'}
    <!-- ==================== OPTION C MATCHDAY LOBBY ==================== -->
    <main id="main" class="mc-split">
      <section class="mc-poster">
        <div class="mc-poster-dots" aria-hidden="true"></div>
        <div class="mc-meta">
          <span class="mc-meta-live">
            <i class="mc-dot"></i>
            <span>{demo ? 'Practice room' : 'Room open'}</span>
          </span>
          <span>{contenderCount} contenders</span>
        </div>

        <h1 class="mc-poster-title">{tournament.name}</h1>

        <div class="mc-poster-cup-wrap">
          <TrophyArt />
        </div>

        {#if demo}
          <div class="mc-ticket">
            <div class="mc-ticket-info">
              <strong class="mc-ticket-label">Everyone’s here</strong>
              <p>You’re the last player in. {hostName} is starting the bracket.</p>
            </div>
            <i class="mc-ticket-barcode" aria-hidden="true"></i>
          </div>
        {:else}
          <section class="mc-ticket" aria-label="Room join code">
            <div class="mc-ticket-info">
              <span class="mc-ticket-label">Join code</span>
              <div class="mc-ticket-code" data-testid="room-code">{tournament.code}</div>
            </div>
            <button
              type="button"
              class="mc-ticket-copy"
              disabled={!ready}
              onclick={copyRoomCode}
              aria-label="Copy room link"
              title="Copy room link"
            >
              <Icon name="copy" size={22} />
            </button>
            <i class="mc-ticket-barcode" aria-hidden="true"></i>
          </section>
          {#if copied}
            <div class="mc-ticket-feedback" role="status">{copied}</div>
          {/if}
        {/if}
      </section>

      <section class="mc-roster" aria-labelledby="lineup-heading">
        <div class="mc-roster-head">
          <h2 id="lineup-heading">
            Lineup
            <b class="mc-count-pill" data-testid="participant-count">{formatCountBadge(tournament.participantCount)}</b>
          </h2>
          <div style="display: flex; align-items: center; gap: 10px;">
            <span class="mc-live-chip" data-live={connection === 'Live'}>
              <i class="mc-dot"></i>
              <span>{connection}</span>
            </span>
            <button type="button" class="mc-btn-ghost" onclick={() => { overlay = 'bracket'; }}>
              <Icon name="bracket" size={18} />
              <span>Bracket</span>
            </button>
          </div>
        </div>

        {#if tournament.participantCount > 12}
          <div class="mc-roster-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              bind:value={rosterQuery}
              placeholder={`Search ${tournament.participantCount.toLocaleString()} players…`}
              oninput={() => { void searchLineup(); }}
              aria-label="Search lineup"
            />
          </div>
        {/if}

        <div class="mc-lineup-list" data-testid="lineup-list">
          {#each displayedParticipants as person (person.index)}
            <div class="mc-person-row">
              <small class="mc-person-num">{String(person.index).padStart(2, '0')}</small>
              <AvatarIcon avatar={person.avatar} size={36} />
              <span class="mc-person-name">{person.name}</span>
              {#if person.isHost}
                <b class="mc-badge-host">Host</b>
              {:else if me && person.index === me.index}
                <b class="mc-badge-you">You</b>
              {/if}
              <i class="mc-person-dot" aria-hidden="true"></i>
            </div>
          {/each}

          {#if !rosterQuery.trim() && tournament.participantCount > displayedParticipants.length}
            <div class="mc-roster-more">
              <span>Showing {displayedParticipants.length} of {tournament.participantCount.toLocaleString()}</span>
              <button type="button" class="mc-btn mc-btn-paper" disabled={loadingRoster} onclick={loadMoreParticipants}>
                {loadingRoster ? 'Loading…' : 'Load more'}
              </button>
            </div>
          {/if}
        </div>

        <div class="mc-controls-stack">
          <div class="mc-rules-summary">
            <span>{tournament.timeLimitSeconds ? `${tournament.timeLimitSeconds}s timer` : 'No timer'}</span>
            <span>·</span>
            <span>{earlyFinishSummary()}</span>
            {#if !demo}
              <span>·</span>
              <span>{tournament.tieBreaker === 'random' ? 'Random tiebreaker' : 'Host breaks ties'}</span>
            {/if}
          </div>

          {#if problem}<p class="mc-error" role="alert">{problem}</p>{/if}

          {#if data.host}
            <button type="button" class="mc-settings-trigger" disabled={!ready || busy} onclick={openSettings}>
              <Icon name="gear" size={18} />
              <span>Tournament settings</span>
            </button>
            <button type="button" class="mc-launch" disabled={!ready || busy} onclick={startRoom}>
              <span>{busy ? 'Starting…' : 'Start tournament'}</span>
              <Icon name="arrow" size={32} class="mc-launch-arrow" />
            </button>
          {:else}
            <div class="mc-launch-wait" role="status">
              Waiting for {hostName} to start…
            </div>
          {/if}
        </div>
        <div class="sr-only" role="status">{busy ? 'Working…' : activity}</div>
      </section>
    </main>

  {:else if tournament.phase === 'live' && match}
    <!-- ==================== LIVE VOTING & WINNER REVEAL VIEW ==================== -->
    {@const totalVotes = match.voteCount}
    {@const revealedCounts = match.counts}
    {@const isRevealing = match.status === 'revealing'}
    {@const winnerName = match.winner !== null ? match.entrants[match.winner] : null}
    {@const isFinalMatch = match.id === tournament.matches.length - 1}
    <main id="main" class="mc-sheet-stage">
      <section class="mc-sheet mc-sheet-wide" aria-labelledby="vote-heading">
        <div class="mc-vote-meta">
          <span>{tournament.name}</span>
          <span>{roundLabel(match.round, totalRounds)} · Match {match.id + 1} of {tournament.matches.length}</span>
        </div>

        <div class="mc-vote-top">
          {@render votingStatus()}
          <div class="mc-sheet-actions">
            {#if data.host}
              <button type="button" class="mc-btn mc-btn-paper" disabled={!ready} onclick={openSettings}>
                <Icon name="gear" size={16} />
                <span>Settings</span>
              </button>
            {/if}
            <button type="button" class="mc-btn mc-btn-paper" onclick={() => { overlay = 'bracket'; }}>
              <Icon name="bracket" size={16} />
              <span>View full bracket</span>
            </button>
          </div>
        </div>

        {#if !isRevealing}
          <div class="mc-sheet-head">
            <div>
              <h1 id="vote-heading">
                {#if match.status === 'closed'}
                  Match results
                {:else if pickedSlot !== null && match.entrants[pickedSlot]}
                  {match.entrants[pickedSlot]} gets your vote!
                {:else if voted}
                  Vote locked in
                {:else}
                  Pick your favorite
                {/if}
              </h1>
            </div>
          </div>
        {/if}

        {#if remainingSeconds !== null && !isRevealing}
          <div
            class="mc-timer-bar"
            class:urgent={remainingSeconds <= 10}
            role="progressbar"
            aria-label="Matchup time remaining"
            aria-valuemin={0}
            aria-valuemax={tournament.timeLimitSeconds ?? remainingSeconds}
            aria-valuenow={remainingSeconds}
            data-testid="match-timer"
          >
            <div class="mc-timer-fill" style:width={remainingPercent + '%'}></div>
            <span class="mc-timer-label">
              {remainingSeconds > 0 ? `${formatTimer(remainingSeconds)} remaining` : 'Closing voting…'}
            </span>
          </div>
        {/if}

        <div
          class="mc-choices"
          class:is-revealing={isRevealing}
          class:reveal-0={isRevealing && match.winner === 0}
          class:reveal-1={isRevealing && match.winner === 1}
        >
          {#each [0, 1] as index}
            {@const slot = index as Slot}
            {@const entrant = match.entrants[slot] ?? 'TBD'}
            {@const isPicked = pickedSlot === slot}
            {@const isWinner = isRevealing && match.winner === slot}
            {@const isEliminated = isRevealing && match.winner !== null && match.winner !== slot}
            {@const count = revealedCounts ? revealedCounts[slot] : null}
            {@const percent = count !== null && totalVotes ? Math.round((count / totalVotes) * 100) : 0}
            <div class="mc-choice-cell" class:eliminated={isEliminated} aria-hidden={isEliminated}>
              {#if isWinner}
                {@const loserSlot = (slot === 0 ? 1 : 0) as Slot}
                {@const loserName = match.entrants[loserSlot] ?? 'TBD'}
                {@const winnerCount = revealedCounts ? revealedCounts[slot] : 0}
                {@const loserCount = revealedCounts ? revealedCounts[loserSlot] : 0}
                {@const winnerPct = totalVotes ? Math.round((winnerCount / totalVotes) * 100) : 0}
                {@const loserPct = totalVotes ? Math.round((loserCount / totalVotes) * 100) : 0}
                <div class={`mc-choice mc-choice-slot-${slot} winner-reveal`}>
                  <span class="mc-winner-stamp" data-testid="winner-stamp">
                    <Icon name="trophy" size={16} />
                    <span>Winner</span>
                  </span>

                  <h1 id="vote-heading" class="mc-winner-headline">{entrant} wins!</h1>
                  {#if match.tieBreaker}
                    <strong>{match.tieBreaker === 'random' ? 'Tie broken at random' : 'Tie broken by the host'}</strong>
                  {/if}

                  <div class="mc-reveal-summary">
                    <div class="mc-reveal-row mc-reveal-row-win">
                      <strong>{entrant}</strong>
                      <span data-testid={'count-' + slot}>
                        {winnerCount} {winnerCount === 1 ? 'vote' : 'votes'}
                      </span>
                      <b>{winnerPct}%</b>
                    </div>
                    <div class="mc-meter" aria-hidden="true">
                      <span style:width={winnerPct + '%'}></span>
                    </div>
                    <div class="mc-reveal-row mc-reveal-row-lose">
                      <span>{loserName}</span>
                      <span data-testid={'count-' + loserSlot}>
                        {loserCount} {loserCount === 1 ? 'vote' : 'votes'}
                      </span>
                      <b>{loserPct}%</b>
                    </div>
                  </div>
                </div>
              {:else}
                <button
                  type="button"
                  class={`mc-choice mc-choice-slot-${slot}`}
                  class:picked={isPicked && !isRevealing}
                  class:dimmed={!isRevealing && pickedSlot !== null && !isPicked}
                  disabled={!ready || busy || voted || match.status !== 'open' || remainingSeconds === 0}
                  tabindex={isEliminated ? -1 : 0}
                  aria-label={`Vote for ${entrant}`}
                  aria-pressed={isPicked}
                  onclick={() => act('vote', slot)}
                >
                  <span class="mc-choice-slot">Contender 0{slot + 1}</span>

                  {#if demo}
                    <svg class="mc-snack" width="84" height="84" viewBox="0 0 120 120" aria-hidden="true">
                      <use href={`#snack-${entrant.toLowerCase()}`} />
                    </svg>
                  {/if}
                  <span class="mc-choice-name">
                    {#if isPicked && !isRevealing}<Icon name="tick" size={28} />{/if}
                    <span>{entrant}</span>
                  </span>

                  {#if count !== null && !isEliminated}
                    <div class="mc-choice-tally">
                      <div class="mc-choice-counts">
                        <span data-testid={'count-' + slot}>{count} {count === 1 ? 'vote' : 'votes'}</span>
                        <span>{percent}%</span>
                      </div>
                      <div class="mc-meter" aria-hidden="true">
                        <span style:width={percent + '%'}></span>
                      </div>
                    </div>
                  {:else if !isEliminated}
                    <span class="mc-choice-cta">
                      {#if isPicked}
                        Locked in
                      {:else if voted}
                        Votes hidden until end
                      {:else}
                        Tap to vote
                      {/if}
                    </span>
                  {/if}
                </button>
              {/if}
            </div>
          {/each}
          <i class="mc-vs-badge" aria-hidden="true">VS</i>
        </div>

        {#if isRevealing}
          <div
            class="mc-timer-bar mc-reveal-bar"
            role="progressbar"
            aria-label="Next matchup countdown"
            aria-valuemin={0}
            aria-valuemax={REVEAL_DURATION_SECONDS}
            aria-valuenow={remainingSeconds ?? 0}
            data-testid="reveal-timer"
          >
            <div class="mc-timer-fill" style:width={remainingPercent + '%'}></div>
            <span class="mc-timer-label">
              {#if (remainingSeconds ?? 0) > 0}
                {isFinalMatch ? `Crowning champion in ${remainingSeconds}s…` : `Next matchup in ${remainingSeconds}s…`}
              {:else}
                {isFinalMatch ? 'Crowning champion…' : 'Loading next matchup…'}
              {/if}
            </span>
          </div>
        {:else}
          <div class="mc-vote-progress">
            <div class="mc-fans" aria-hidden="true">
              {#each match.votedAvatars as av, i (`v-${i}`)}
                <span><AvatarIcon avatar={av} size={34} /></span>
              {/each}
              {#each tournament.participants.slice(match.votedAvatars.length, 8) as pending, i (`p-${i}`)}
                <span class="pending"><AvatarIcon avatar={pending.avatar} size={34} /></span>
              {/each}
            </div>
            <span class="mc-vote-progress-text" data-testid="vote-progress">
              {totalVotes.toLocaleString()} of {tournament.participantCount.toLocaleString()} voted
            </span>
            {#if remainingSeconds !== null}
              <b class="mc-vote-clock">
                <Icon name="clock" size={20} />
                <span>{formatTimer(remainingSeconds)}</span>
              </b>
            {/if}
          </div>

          {#if voted && match.status === 'open'}
            <p class="mc-status-note" style="text-align: center; color: var(--ink);">
              You voted in this matchup.
            </p>
          {:else if !data.host && revealedCounts && revealedCounts[0] === revealedCounts[1]}
            <p class="mc-status-note" role="status">Waiting for the host to break the tie.</p>
          {/if}
        {/if}

        {#if data.host}
          <div class="mc-host-bar">
            {#if isRevealing}
              <div class="mc-host-bar-row">
                <button type="button" class="mc-btn mc-btn-dark" disabled={!ready || busy} onclick={() => act('next')}>
                  <span>{isFinalMatch ? 'Crown champion now' : 'Next matchup now'}</span>
                  <Icon name="arrow" size={16} />
                </button>
              </div>
            {:else if match.status === 'open'}
              <div class="mc-host-bar-row">
                <button type="button" class="mc-btn mc-btn-dark" disabled={!ready || busy} onclick={() => act('close')}>
                  Close voting
                </button>
              </div>
            {:else if revealedCounts && revealedCounts[0] === revealedCounts[1]}
              <p style="font-weight: 700;">
                {revealedCounts[0] === 0
                  ? 'No votes were cast. Choose the contender who advances.'
                  : 'The vote is tied. Choose the contender who advances.'}
              </p>
              <div class="mc-host-bar-row">
                <button type="button" class="mc-btn mc-btn-blue" disabled={!ready || busy} onclick={() => act('advance', 0)}>
                  Advance {match.entrants[0]}
                </button>
                <button type="button" class="mc-btn mc-btn-amber" disabled={!ready || busy} onclick={() => act('advance', 1)}>
                  Advance {match.entrants[1]}
                </button>
              </div>
            {:else if revealedCounts}
              <button type="button" class="mc-launch" disabled={!ready || busy} onclick={() => act('advance')}>
                <span>Advance {match.entrants[revealedCounts[0] > revealedCounts[1] ? 0 : 1]}</span>
                <Icon name="arrow" size={28} class="mc-launch-arrow" />
              </button>
            {/if}
          </div>
        {/if}

        {#if problem}<p class="mc-error" role="alert">{problem}</p>{/if}
        <div class="sr-only" role="status">{busy ? 'Submitting…' : activity}</div>
      </section>
    </main>

  {:else}
    <!-- ==================== CHAMPION VIEW ==================== -->
    <main id="main" class="mc-sheet-stage">
      <section class="mc-sheet" aria-labelledby="champion-heading">
        <div class="mc-sheet-head">
          <div>
            <h1 id="champion-heading">Champion</h1>
          </div>
          <span class="mc-live-chip" data-live={connection === 'Live'}>
            <i class="mc-dot"></i>
            <span>{connection}</span>
          </span>
        </div>

        <div class="mc-champion-box" data-testid="champion-card">
          <TrophyArt />
          <h2>Tournament winner</h2>
          <strong>{tournament.champion}</strong>
        </div>

        <div style="display: grid; gap: 12px;">
          <button type="button" class="mc-launch" onclick={() => { overlay = 'bracket'; }}>
            <span>View full bracket</span>
            <Icon name="bracket" size={28} class="mc-launch-arrow" />
          </button>
          {#if demo}
            <button type="button" class="mc-btn mc-btn-amber" onclick={onReplay}>Play again</button>
          {/if}
          <a class="mc-btn mc-btn-paper" href="/create">
            <Icon name="plus" size={18} />
            <span>Host a new room</span>
          </a>
        </div>
      </section>
    </main>
  {/if}

  {#if editProfileOpen && me}
    <!-- ==================== EDIT PROFILE MODAL ==================== -->
    <div class="mc-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-profile-heading">
      <section class="mc-sheet">
        <div class="mc-sheet-head">
          <div>
            <h2 id="edit-profile-heading">Update profile</h2>
          </div>
          <button
            type="button"
            class="mc-exit-btn"
            onclick={() => { editProfileOpen = false; }}
            aria-label="Close profile editor"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <form onsubmit={saveProfile}>
          <div class="mc-join-grid">
            <AvatarPicker bind:avatar={profileAvatar} disabled={profileBusy} />
            <div class="mc-join-fields">
              <div>
                <label class="mc-label" for="edit-display-name">Display name</label>
                <input
                  id="edit-display-name"
                  class="mc-input"
                  bind:value={profileName}
                  disabled={profileBusy}
                  required
                  maxlength="24"
                  autocomplete="off"
                />
              </div>
            </div>
          </div>

          {#if profileError}<p class="mc-error" role="alert">{profileError}</p>{/if}

          <button type="submit" class="mc-launch" disabled={profileBusy}>
            <span>{profileBusy ? 'Saving…' : 'Save profile'}</span>
            <Icon name="tick" size={28} class="mc-launch-arrow" />
          </button>
        </form>
      </section>
    </div>
  {/if}
</div>
