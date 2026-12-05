<script lang="ts">
  import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} | Bracket Clash</title></svelte:head>
<main id="main" class="shell">
  <section class="panel error-page">
    <p class="eyebrow">Tournament desk / {page.status}</p>
    <h1>{page.error?.message ?? 'Something went wrong.'}</h1>
    <a class="button lime" href="/">Create or join a tournament</a>
  </section>
</main>
