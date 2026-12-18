<script lang="ts">
  import type { TieBreaker } from '$lib/domain';

  let { value = $bindable(), disabled = false }: { value: TieBreaker; disabled?: boolean } = $props();
</script>

<div class="tie-rule" role="radiogroup" aria-labelledby="tie-label">
  <span id="tie-label">Tiebreaker</span>
  <div class="options">
    <label class="mc-preset-btn" class:active={value === 'host'}>
      <input type="radio" name="tieBreaker" value="host" bind:group={value} {disabled} />
      Host breaks the tie
    </label>
    <label class="mc-preset-btn" class:active={value === 'random'}>
      <input type="radio" name="tieBreaker" value="random" bind:group={value} {disabled} />
      Random selection
    </label>
  </div>
</div>

<style>
  .tie-rule {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 14px 0;
    border-bottom: var(--rule-thin);
    font: 700 18px/1.2 var(--font-body);
  }

  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  @media (max-width: 360px) {
    .options {
      width: 100%;
      grid-template-columns: 1fr;
    }
  }

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    min-height: 40px;
    line-height: 1.2;
  }

  input {
    margin: 0;
    accent-color: var(--blue);
  }
</style>
