<script lang="ts">
  interface Props {
    title: string;
    initial: string;
    action: string;
    onSubmit: (name: string) => void;
    onCancel: () => void;
  }
  let { title, initial, action, onSubmit, onCancel }: Props = $props();
  let input: HTMLInputElement;

  $effect(() => {
    input.focus();
    input.select();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const name = input.value.trim();
    if (name) onSubmit(name);
  }
</script>

<div class="scrim ui">
  <button class="away" tabindex="-1" aria-label="Cancel" onclick={onCancel}></button>
  <form
    class="panel"
    onsubmit={submit}
  >
    <label for="name-prompt">{title}</label>
    <input
      id="name-prompt"
      bind:this={input}
      value={initial}
      placeholder="Name"
      spellcheck="false"
      onkeydown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onCancel();
      }}
    />
    <button class="submit" type="submit">{action}</button>
  </form>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.45);
  }
  .away {
    position: absolute;
    inset: 0;
  }
  form {
    position: relative;
    width: 380px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    animation: pop-in 0.18s ease-out;
  }
  label {
    font-weight: 600;
  }
  .scrim input {
    height: 44px;
    padding: 0 14px;
    border-radius: 7px;
    background: var(--canvas);
    box-shadow: inset 0 0 0 1px var(--line-strong);
  }
  .scrim .submit {
    height: 40px;
    padding: 0 16px;
    align-self: flex-end;
    border-radius: 8px;
    background: var(--text);
    color: var(--canvas);
    font-weight: 600;
  }
</style>
