<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import type { Avatar } from '$lib/avatars';
  import { message, tournamentRequest } from '$lib/client';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import AvatarIcon from '$lib/components/AvatarIcon.svelte';
  import Icon from '$lib/components/Icon.svelte';

  const CODE_BAR_CROWD: readonly Avatar[] = [
    { shape: 0, color: 1 },
    { shape: 5, color: 2 },
    { shape: 1, color: 3 }
  ];

  let ready = $state(false);
  let code = $state('');
  let joinError = $state('');
  let busy = $state(false);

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

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
</script>

<svelte:head>
  <title>Bracket Clash | Easily settle any group debate</title>
  <meta
    name="description"
    content="Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins."
  />
  <meta property="og:title" content="Bracket Clash | Easily settle any group debate" />
  <meta
    property="og:description"
    content="Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins."
  />
  <meta name="twitter:title" content="Bracket Clash | Easily settle any group debate" />
  <meta
    name="twitter:description"
    content="Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins."
  />
</svelte:head>

<div class="mc-app">
  <AppHeader navHref="#how-it-works" navLabel="How it works" ctaHref="/join" ctaLabel="Join a room" />

  <main id="main" class="mc-home">
    <section class="mc-home-poster">
      <div class="mc-home-wrap mc-home-poster-inner">
        <div class="mc-home-headline">
          <h1>Settle it in <br />the bracket</h1>
          <p>
            Turn any debate into a live tournament. Vote with friends, one matchup at a time, until one contender wins.
          </p>
          <div class="mc-home-actions">
            <a class="mc-home-launch" href="/create">
              <span>Create a tournament</span>
              <Icon name="arrow" size={28} class="mc-home-launch-arrow" />
            </a>
            <a class="mc-home-demo-link mc-home-micro" href="/demo">
              <Icon name="play" size={26} class="mc-home-play-icon" />
              <span>Try a demo</span>
            </a>
          </div>
        </div>

        <svg class="mc-home-hero-cup" aria-hidden="true" viewBox="0 0 610 454">
          <g fill="none" stroke="var(--amber)" stroke-width="7" stroke-linejoin="round">
            <path d="M77 123H145V333H77M145 212H226M531 123H465V333H531M465 212H395" />
          </g>
          <g fill="var(--amber)">
            <circle cx="145" cy="212" r="8" />
            <circle cx="465" cy="212" r="8" />
          </g>
          <g transform="translate(17 64) rotate(-9 55 55)">
            <use href="#home-tile" width="118" height="118" />
            <use href="#home-av0" x="6" y="6" width="96" height="96" />
          </g>
          <g transform="translate(14 280) rotate(7 55 55)">
            <use href="#home-tile" width="118" height="118" />
            <use href="#home-av1" x="7" y="7" width="94" height="94" />
          </g>
          <g transform="translate(482 65) rotate(7 55 55)">
            <use href="#home-tile" width="118" height="118" />
            <use href="#home-av3" x="8" y="8" width="92" height="92" />
          </g>
          <g transform="translate(482 278) rotate(-8 55 55)">
            <use href="#home-tile" width="118" height="118" />
            <use href="#home-av2" x="8" y="8" width="92" height="92" />
          </g>
          <g transform="rotate(-23 305 230)">
            <use href="#home-cup" x="157" y="106" width="306" height="246" />
          </g>
          <path
            d="M245 69l-21-37 17-7 13 40ZM276 63l8-53 20 5-18 50ZM317 61l30-37 14 14-38 31Z"
            fill="var(--amber)"
          />
          <use href="#home-shine" x="235" y="357" width="46" height="60" />
          <use href="#home-shine" x="515" y="196" width="44" height="56" />
          <use href="#home-shine" x="56" y="191" width="34" height="48" />
        </svg>
      </div>
    </section>

    <section id="how-it-works" class="mc-home-wrap mc-home-steps">
      <div class="mc-home-section-heading">
        <h2>How it works</h2>
        <span class="mc-home-rule" aria-hidden="true"></span>
        <span class="mc-home-micro">No account needed</span>
      </div>

      <ol>
        <li>
          <div class="mc-home-step-art">
            <span>01</span>
            <svg viewBox="0 0 186 92" aria-hidden="true">
              <g transform="translate(0 -2.5) rotate(-5 91 45)">
                <g fill="none" stroke="#121212" stroke-width="4">
                  <path d="M76 22h20v50H76m20-25h20" />
                </g>
                <g stroke="#121212" stroke-width="3">
                  <path fill="#121212" d="M12 7h68v30H12zM12 56h68v30H12zM112 31h68v30h-68Z" />
                  <path fill="var(--amber)" d="M9 4h68v30H9z" />
                  <path fill="white" d="M9 53h68v30H9z" />
                  <path fill="var(--blue)" d="M109 28h68v30h-68z" />
                  <path stroke="white" stroke-width="4" fill="none" d="M130 43l9 8 16-16" />
                </g>
                <path
                  stroke="#121212"
                  stroke-width="4"
                  d="M19 19h45m-45 49h35"
                  fill="none"
                />
              </g>
            </svg>
          </div>
          <h3>Build your bracket</h3>
          <p>Add 2–64 contenders, from snacks to songs. We’ll pair them up for you.</p>
        </li>

        <li>
          <Icon name="cross" class="mc-home-step-cross" />
          <div class="mc-home-step-art">
            <span>02</span>
            <svg viewBox="0 0 186 92" aria-hidden="true">
              <g transform="translate(0 -3) rotate(7 92 46)">
                <path fill="#121212" stroke="#121212" stroke-width="3.5" d="M16 20h157v62H16z" />
                <path fill="white" stroke="#121212" stroke-width="3.5" d="M12 16h157v62H12z" />
                <path stroke="#121212" stroke-width="2" stroke-dasharray="5 4" d="M120 16v62" />
                <path
                  stroke="#121212"
                  stroke-width="3"
                  d="M129 25v44m5-44v44m8-44v44m4-44v44m9-44v44m5-44v44"
                />
                <text x="67" y="58" text-anchor="middle" font-size="28" letter-spacing="1" fill="#121212">K7MX4P</text>
              </g>
              <use href="#home-av0" x="2" y="51" width="39" height="39" />
              <use href="#home-av1" x="32" y="52" width="38" height="38" />
            </svg>
          </div>
          <h3>Share the room</h3>
          <p>
            Send the six-character room code. Friends join with a name and avatar, then you start the tournament.
          </p>
        </li>

        <li>
          <Icon name="cross" class="mc-home-step-cross" />
          <div class="mc-home-step-art">
            <span>03</span>
            <svg viewBox="0 0 186 92" aria-hidden="true">
              <g transform="rotate(-5 60 52)" stroke="#121212" stroke-width="3">
                <path fill="#121212" d="M12 22h99v61H12z" />
                <path fill="white" d="M8 18h99v61H8z" />
                <path fill="var(--blue)" d="M18 29h78v14H18z" />
                <path fill="var(--amber)" d="M18 53h41v14H18z" />
              </g>
              <use href="#home-cup" x="83" y="0" width="104" height="84" transform="rotate(4 136 42)" />
            </svg>
          </div>
          <h3>Vote to the finish</h3>
          <p>
            Everyone gets one vote per matchup. Scores appear when voting closes, and winners advance until there’s a champion.
          </p>
        </li>
      </ol>
    </section>

    <section class="mc-home-code-bar" id="join">
      <div class="mc-home-wrap mc-home-code-bar-inner">
        <div class="mc-home-code-lead">
          <div class="mc-home-crowd" aria-hidden="true">
            {#each CODE_BAR_CROWD as avatar, idx (idx)}
              <AvatarIcon {avatar} size={42} />
            {/each}
          </div>
          <h2>Got a room code?</h2>
        </div>

        <div class="mc-home-code-form-wrap">
          <form class="mc-home-code-form" onsubmit={joinRoom}>
            <input
              id="home-join-code"
              name="code"
              aria-label="Six-character room code"
              bind:value={code}
              disabled={!ready || busy}
              maxlength="6"
              pattern="[A-Za-z0-9]{6}"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              required
              placeholder="K7MX4P"
            />
            <button type="submit" class="mc-home-code-btn mc-home-micro" disabled={!ready || busy}>
              <span>{busy ? 'Finding…' : 'Enter room'}</span>
              <Icon name="arrow" size={18} />
            </button>
          </form>
          {#if joinError}
            <p class="mc-home-code-error" role="alert">{joinError}</p>
          {/if}
        </div>
      </div>
    </section>

    <footer class="mc-home-footer">
      <div class="mc-home-wrap mc-home-footer-inner">
        <button type="button" class="mc-brand mc-home-footer-brand" onclick={scrollToTop}>
          <span class="mc-wordmark">BRACKET <Icon name="cross" /> CLASH</span>
        </button>
      </div>
    </footer>
  </main>


  <svg width="0" height="0" aria-hidden="true" style="position:absolute;overflow:hidden">
    <defs>
      <symbol id="home-tile" viewBox="0 0 118 118">
        <rect x="8" y="8" width="108" height="108" fill="#121212" />
        <rect x="2.5" y="2.5" width="103" height="103" stroke="#121212" stroke-width="5" fill="#f5f3ea" />
      </symbol>
      <symbol id="home-shine" viewBox="0 0 50 64">
        <path
          fill="#fff8df"
          stroke="#121212"
          stroke-width="3.8"
          stroke-linejoin="round"
          d="M25 2Q27 29 48 32 28 34 25 62 22 35 2 32 23 30 25 2Z"
        />
      </symbol>
      <symbol id="home-cup" viewBox="0 0 336 270">
        <g
          transform="translate(171 137) rotate(12) translate(-165 -139)"
          stroke="#141414"
          stroke-linecap="square"
          stroke-linejoin="round"
          stroke-width="7"
        >
          <path
            fill="#151515"
            d="M103 67H28Q12 163 130 158L122 132Q57 143 54 89H109ZM224 67H303Q315 163 199 158L208 132Q275 142 278 89H216Z"
          />
          <path
            fill="#fff8df"
            d="M103 58H19Q3 154 128 149L120 123Q47 133 45 81H109ZM218 58H294Q306 154 194 149L203 123Q266 133 269 81H213Z"
          />
          <path
            fill="#161616"
            d="M88 46H247Q244 176 188 188V210L218 225V243H122V222L150 210V185Q102 175 88 46Z"
          />
          <path
            fill="#fff8df"
            d="M77 40H235Q235 166 171 180V209L200 222H113L142 209V180Q79 168 77 40Z"
          />
          <path fill="#141414" stroke="none" d="M214 63H226C223 128 205 164 162 173V204H154V164C191 156 209 126 214 63Z" />
          <path fill="#fff8df" d="M72 32H242V54H72ZM110 218H205V241H110Z" />
          <path
            fill="#141414"
            stroke-width="3"
            d="M157 75 168 98 194 101 175 118 180 143 157 131 135 143 139 118 121 101 147 98Z"
          />
          <path fill="none" d="M97 73l5 22m6 14 4 8" />
        </g>
        <g fill="#fff8df" stroke="#141414" stroke-width="4">
          <path
            d="M51 4Q53 31 76 33 55 37 51 60 48 37 25 33 47 31 51 4ZM270 160Q273 196 305 199 272 202 270 238 266 203 235 199 267 195 270 160Z"
          />
        </g>
        <path
          d="M46 168l-25 21m54-10-10 28M287 58l32-13m-41-6 13-21"
          fill="none"
          stroke="#151515"
          stroke-width="7"
        />
      </symbol>
      <symbol id="home-av0" viewBox="-4 -4 108 108">
        <g transform="rotate(-7 50 50)">
          <path
            d="M48 6Q51 0 54 7L63 21 81 14Q88 12 86 21L82 37 96 46Q103 51 96 55L82 64 86 81Q88 89 80 86L64 80 54 94Q50 101 46 94L36 80 19 86Q12 89 14 80L18 64 4 55Q-2 51 4 46L19 37 14 20Q12 12 20 14L37 21Z"
            fill="#ffcc29"
            stroke="#121212"
            stroke-width="5"
            stroke-linejoin="round"
          />
          <g transform="translate(4 0) skewX(-5)">
            <ellipse cx="37" cy="50" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="42" cy="49" rx="6.7" ry="11.8" fill="#121212" />
            <ellipse cx="63" cy="50" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="68" cy="49" rx="6.7" ry="11.8" fill="#121212" />
          </g>
        </g>
      </symbol>
      <symbol id="home-av1" viewBox="-4 -4 108 108">
        <g transform="rotate(-6 50 50)">
          <path
            d="M49 7c24 0 42 17 42 42v34Q91 98 77 91L63 84 52 91Q48 94 42 90L32 84 19 91Q7 96 7 83V49C7 24 24 7 49 7Z"
            fill="#9f86ff"
            stroke="#121212"
            stroke-width="5"
            stroke-linejoin="round"
          />
          <g transform="translate(4 0) skewX(-5)">
            <ellipse cx="37" cy="46" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="34" cy="47" rx="6.7" ry="11.8" fill="#121212" />
            <ellipse cx="63" cy="46" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="60" cy="47" rx="6.7" ry="11.8" fill="#121212" />
          </g>
        </g>
      </symbol>
      <symbol id="home-av2" viewBox="-4 -4 108 108">
        <g transform="rotate(7 50 50)">
          <path
            d="M7 48a43 43 0 1 1 86 0v32q0 9-8 9H15q-8 0-8-9Z"
            fill="#2eaceb"
            stroke="#121212"
            stroke-width="5"
            stroke-linejoin="round"
          />
          <g transform="translate(4 0) skewX(-5)">
            <ellipse cx="37" cy="49" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="33" cy="49" rx="6.7" ry="11.8" fill="#121212" />
            <ellipse cx="63" cy="49" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="59" cy="49" rx="6.7" ry="11.8" fill="#121212" />
          </g>
        </g>
      </symbol>
      <symbol id="home-av3" viewBox="-4 -4 108 108">
        <g transform="rotate(-5 50 50)">
          <path
            d="M50 14C61-7 87 8 81 28C106 27 106 57 88 61C104 82 76 101 62 83C57 104 26 99 29 77C7 88-6 58 14 47C-5 31 16 9 31 21Q35 2 50 14Z"
            fill="#fea0c6"
            stroke="#121212"
            stroke-width="5"
            stroke-linejoin="round"
          />
          <g transform="translate(4 0) skewX(-5)">
            <ellipse cx="37" cy="50" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="40" cy="50" rx="6.7" ry="11.8" fill="#121212" />
            <ellipse cx="63" cy="50" rx="12.8" ry="19" fill="white" stroke="#121212" stroke-width="3.2" />
            <ellipse cx="66" cy="50" rx="6.7" ry="11.8" fill="#121212" />
          </g>
        </g>
      </symbol>
    </defs>
  </svg>
</div>
