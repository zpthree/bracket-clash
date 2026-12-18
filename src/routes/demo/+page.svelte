<script lang="ts">
  import TournamentRoom from '$lib/components/TournamentRoom.svelte';
  import { DemoRoom } from '$lib/demo';

  let demo = $state.raw(new DemoRoom());
</script>

{#key demo}
  <TournamentRoom data={demo.initialData()} {demo} onReplay={() => (demo = new DemoRoom())} />
{/key}

<svg width="0" height="0" aria-hidden="true" style="position:absolute;overflow:hidden">
  <defs>
    <symbol id="snack-popcorn" viewBox="0 0 120 120">
      <g stroke="#121212" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
        <g transform="rotate(-9 60 60)">
          <path fill="#121212" d="M27 51Q15 44 24 34Q24 22 35 22Q43 7 53 17Q66-3 79 19Q94 16 94 29Q109 34 99 50L92 109H36Z" />
          <path fill="#fff8df" d="M24 51Q12 46 20 34Q19 22 31 22Q34 9 48 14Q55 1 67 11Q79 7 82 19Q96 16 92 31Q106 36 95 51Z" />
          <path stroke="none" fill="var(--amber)" d="M21 35Q37 28 40 45Q49 21 61 36Q72 38 71 51H22ZM64 10Q66 20 75 22Q84 25 84 34Q93 31 97 43L99 36L91 30Q93 19 82 19Q77 8 64 10Z" />
          <path fill="none" stroke-width="3" d="M31 22q6-1 8 4m8-12 3 3m19 5q-12-6-13 6m35 2q-9-2-11 6M30 37q8-3 10 5 5-15 19-8 3 1 4 4m5-5q8 2 7 11" />
          <path fill="#fff8df" d="M19 43q7 7 13 0 7 7 13 0 7 7 13 0 7 7 13 0 7 7 13 0 7 7 13 0l-10 61H29Z" />
          <path fill="var(--blue)" stroke="none" d="M21 47q4 4 11-1l7 56h-8ZM45 46q7 5 13 0v56H48ZM71 46q7 5 13 0l-7 56h-9Z" />
          <path stroke-width="2" fill="#121212" d="M90 48q3 0 6-2l-9 57h-5Z" />
          <path fill="var(--amber)" d="M79 72a21 19 0 1 1-42 0 21 19 0 1 1 42 0Z" />
          <path stroke-width="2" fill="#121212" d="m58 59 4 8 9 1-7 7 2 9-8-5-8 5 2-9-7-7 9-1Z" />
        </g>
        <path stroke-linecap="square" d="M5 20l8 6M17 9l4 9M105 88l4 7m-4-17 9 4" />
        <path stroke-width="2.3" fill="#fff8df" d="M105 3q1 9 10 10-9 2-10 11-1-9-10-11 9-1 10-10ZM14 76q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10Z" />
      </g>
    </symbol>

    <symbol id="snack-nachos" viewBox="0 0 120 120">
      <g stroke="#121212" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
        <g transform="rotate(-8 60 60)">
          <path fill="#121212" d="M9 69h106q-1 20-26 33H38Q16 93 9 69Z" />
          <ellipse cx="60" cy="67" rx="53" ry="14" fill="#fff8df" />
          <path fill="var(--amber)" d="M17 69 13 32Q12 26 18 28L58 40 54 65ZM56 63 87 24Q90 20 93 26l11 45Z" />
          <path fill="var(--amber)" d="M25 54 50 14q3-5 6 0l25 43Z" />
          <path stroke="none" fill="#fff8df" d="M48 26 53 16l7 11-7-4ZM17 43 16 31l12 4-8 1ZM85 35l5-8 4 12-5-6Z" />
          <path fill="var(--blue)" d="M24 55q-9-4-6-10 2-6 10-4 3-9 16-3 8-9 17 0 16-7 20 6 13-2 14 10l-23 9Z" />
          <path fill="var(--amber)" d="M13 72 35 47Q40 42 42 48L54 77ZM52 75 50 46q0-6 5-3l28 12 14-8q5-2 5 3l-5 23Z" />
          <path fill="#fff8df" stroke="none" d="M27 62l12-14 3 9-5-3ZM55 57l-2-11 12 5-9-1ZM90 55l9-5-2 9-1-5Z" />
          <path fill="var(--amber)" d="M49 79 73 51q4-6 6 0l12 27Z" />
          <path stroke-width="3" fill="#65d694" fill-rule="evenodd" d="M81 36a11 8 0 1 1-22 0 11 8 0 1 1 22 0Zm-7 0a4 3 0 1 1-8 0 4 3 0 1 1 8 0Z" transform="rotate(34 70 36)" />
          <path stroke-width="3.5" d="M38 61h.1m-5 5h.1m24-11h.1M75 62h.1m-5 5h.1M54 29h.1m-6 2h.1M94 62h.1m-6 5h.1M25 35h.1" />
          <path fill="#fff8df" d="M7 66q53 16 106 0Q107 87 84 98H36Q14 87 7 66Z" />
          <path stroke="none" fill="var(--blue)" d="M14 76Q60 89 106 76l-5 7q-42 10-82 0Z" />
          <path stroke="none" fill="#121212" d="M98 72l13-3Q101 89 83 97H70Q90 88 98 72Z" />
        </g>
        <path fill="#fff8df" stroke-width="2.5" d="M97 2q1 9 10 11-9 1-10 11-1-10-10-11 9-2 10-11ZM13 94q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10Z" />
        <path stroke-linecap="square" d="m6 18 10 5m1-16 6 9M97 103l4 7m5-16 8 3" />
      </g>
    </symbol>

    <symbol id="snack-fries" viewBox="0 0 120 120">
      <g stroke="#121212" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
        <g transform="rotate(9 60 60)">
          <path fill="#121212" d="M21 50h79l-9 60H36Z" />
          <path fill="var(--amber)" d="m28 63-16-40 12-5 14 35-7-39 13-2 6 32 1-38 14 1-2 49 12-40 13 4-9 31 13-25 11 6-20 39Z" />
          <path fill="none" stroke="#fff8df" d="m18 25 6 15m12-22 3 13m17-19v16m22-6-4 14m20-4-5 10" />
          <path fill="var(--amber)" d="m32 64-7-31 13-3 9 29-2-32 13-2 2 34 5-22 13 3-5 22 9-22 12 4-10 22Z" />
          <path fill="none" stroke="#fff8df" d="m31 37 2 8m17-13 1 13m17-2-2 9m19-6-1 4" />
          <path fill="var(--blue)" d="M18 46h15q4 13 25 13t25-13h15l-11 59H29Z" />
          <path fill="#121212" stroke="none" d="M91 48h5l-10 56H78Z" />
          <path fill="none" stroke="#fff8df" d="M25 53l4 23m1 7 1 6" />
          <path fill="var(--amber)" d="m57 64 5 10 12 1-9 8 3 12-11-6-10 6 2-12-8-8 11-1Z" />
        </g>
        <path fill="#fff8df" stroke-width="2.5" d="M104 6q1 9 10 11-9 1-10 11-1-10-10-11 9-2 10-11ZM10 65q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9Z" />
        <path fill="none" stroke-linecap="square" d="m4 41 9 2m-3-16 7 6m79 58 9 7m-4-20 12 1" />
      </g>
    </symbol>

    <symbol id="snack-pretzel" viewBox="0 0 120 120">
      <g stroke="#121212" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g transform="rotate(-10 60 60)">
          <path stroke-width="22" transform="translate(2 5)" d="M30 79C57 77 59 26 85 26C119 26 99 94 59 94S-1 26 33 26C59 26 61 77 88 79" />
          <path stroke-width="22" d="M30 79C57 77 59 26 85 26C119 26 99 94 59 94S-1 26 33 26C59 26 61 77 88 79" />
          <path stroke="#ed8127" stroke-width="15.5" d="M30 79C57 77 59 26 85 26C119 26 99 94 59 94S-1 26 33 26C59 26 61 77 88 79" />
          <path stroke="var(--amber)" stroke-width="10" d="M30 77C57 75 59 24 85 24C119 24 99 92 59 92S-1 24 33 24C59 24 61 75 88 77" />
          <g stroke-linecap="butt">
            <path stroke-width="22" d="M43.2 29.1C55.8 37.3 61.7 59.8 73.3 71.6" />
            <path stroke="#ed8127" stroke-width="15.5" d="M40.1 27.4C55.7 34.1 61.5 61.9 75.6 73.7" />
            <path stroke="var(--amber)" stroke-width="10" d="M40.1 25.4C55.7 32.1 61.5 59.9 75.6 71.7" />
            <path stroke-width="22" d="M101.2 54.9C97.0 73.4 81.0 94.0 59.0 94.0C37.0 94.0 21.0 73.4 16.8 54.9" />
            <path stroke="#ed8127" stroke-width="15.5" d="M102.1 49.9C99.8 69.5 83.0 94.0 59.0 94.0C35.0 94.0 18.2 69.5 15.9 49.9" />
            <path stroke="var(--amber)" stroke-width="10" d="M102.1 47.9C99.8 67.5 83.0 92.0 59.0 92.0C35.0 92.0 18.2 67.5 15.9 47.9" />
          </g>
          <path stroke="#fff8df" stroke-width="3.3" d="M13 43Q13 24 28 22M74 25Q82 18 93 25M40 86Q49 92 61 90" />
          <path stroke="none" fill="#fff8df" d="M17 51l5 2-2 5-5-2ZM39 69l4-4 3 3-4 4ZM33 29l5-2 1 4-5 1ZM46 37l5 1-1 5-5-2ZM58 49l5-1 1 4-4 2ZM65 61l4-2 2 5-4 1ZM68 93l4-4 3 4-4 3ZM84 82l4-4 3 4-4 3ZM94 51l6-2 1 5-6 1ZM98 33l5 2-2 5-5-2Z" />
        </g>
        <path stroke-width="3.7" stroke-linecap="square" d="M5 17l7 5M18 7l3 8M95 98l5 8M106 87l8 3" />
        <path fill="#fff8df" stroke-width="2.5" d="M14 88Q15 98 24 99 16 100 14 110 12 101 4 99 13 97 14 88Z" />
      </g>
    </symbol>
  </defs>
</svg>
