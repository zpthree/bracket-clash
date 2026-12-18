<script lang="ts">
  import TournamentRoom from '$lib/components/TournamentRoom.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<TournamentRoom {data} />
