<script lang="ts">
  import { page } from '$app/state';
  import AppHeader from '$lib/components/AppHeader.svelte';
  import Icon from '$lib/components/Icon.svelte';
</script>

<svelte:head><title>{page.status} | Bracket Clash</title></svelte:head>
<div class="mc-app">
  <AppHeader />
  <main id="main" class="mc-sheet-stage">
    <section class="mc-sheet mc-error-sheet">
      <div class="mc-sheet-head">
        <div>
          <h1>{page.error?.message ?? 'Something went wrong.'}</h1>
        </div>
      </div>
      <a class="mc-launch" href="/create">
        <span>Create or join a room</span>
        <Icon name="arrow" size={28} class="mc-launch-arrow" />
      </a>
    </section>
  </main>
</div>
