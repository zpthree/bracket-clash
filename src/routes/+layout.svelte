<script lang="ts">
  import '../app.css';
  let { children } = $props();
</script>

<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <div class="top-inner">
    <a class="wordmark" href="/" aria-label="Bracket Clash home"><span>BRACKET</span><strong>CLASH</strong></a>
    <a class="top-link" href="/">Create or join</a>
  </div>
</header>
{@render children()}
<footer class="site-footer">
  <span>BRACKET CLASH</span>
  <span>Community voting, one matchup at a time.</span>
</footer>
