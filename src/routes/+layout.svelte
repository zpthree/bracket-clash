<script lang="ts">
  import { page } from '$app/state';
  import '../app.css';
  let { children } = $props();

  const ogImage = $derived(new URL('/og-image.png', page.url.origin).href);
</script>

<svelte:head>
  <meta property="og:site_name" content="Bracket Clash" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content={ogImage} />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Bracket Clash tournament bracket with four contenders competing for the trophy" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content={ogImage} />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
{@render children()}
