<script lang="ts">
  import {
    CalendarDays,
    Euro,
    NotebookPen,
    Save,
    ShoppingBasket,
    Trophy,
    Utensils,
    UsersRound
  } from 'lucide-svelte';
  import type { HomeData } from '$lib/server/viennoiseries';

  let { data, form }: { data: HomeData; form?: { saved?: boolean; message?: string } } = $props();

  const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const suggestedBuyer = $derived(data.people.find((person) => person.id === data.suggestedBuyerIds[0]));
  const suggestedLabel = $derived(
    data.suggestedBuyerIds.length > 1 ? `${data.suggestedBuyerIds.length} a egalite` : suggestedBuyer?.name
  );

  let brought = $state<Record<string, number>>({});
  let eaten = $state<Record<string, number>>({});

  $effect(() => {
    for (const pastry of data.pastries) {
      brought[`brought-${pastry.id}`] ??= 0;
    }

    for (const person of data.people) {
      for (const pastry of data.pastries) {
        eaten[`eaten-${person.id}-${pastry.id}`] ??= 0;
      }
    }
  });

  function change(target: Record<string, number>, key: string, delta: number) {
    target[key] = Math.max(0, (target[key] ?? 0) + delta);
  }

  function total(values: Record<string, number>) {
    return Object.values(values).reduce((sum, value) => sum + value, 0);
  }

  function maximum(values: number[]) {
    return Math.max(1, ...values);
  }

  function formatCents(value: number) {
    return euros.format(value / 100);
  }

  function shortName(name: string) {
    return name
      .replace('Pain au chocolat', 'Pain choc.')
      .replace('Pain aux raisins', 'Raisins')
      .replace('Chausson aux pommes', 'Chausson');
  }
</script>

<svelte:head>
  <title>Viennoiseries du mardi</title>
  <meta
    name="description"
    content="Application locale de suivi des viennoiseries du mardi au bureau."
  />
</svelte:head>

<main class="shell">
  <header class="topbar">
    <div class="brand">
      <img src="/favicon.svg" alt="" />
      <div>
        <p class="eyebrow">Bureau local</p>
        <h1>Viennoiseries du mardi</h1>
      </div>
    </div>
    <div class="next-turn">
      <CalendarDays size={18} />
      <span>{data.nextTuesday}</span>
      {#if suggestedLabel}
        <strong>{suggestedLabel}</strong>
      {/if}
    </div>
  </header>

  {#if form?.saved}
    <div class="notice success">Mardi enregistre. Les compteurs sont a jour.</div>
  {:else if form?.message}
    <div class="notice error">{form.message}</div>
  {/if}

  <section class="workbench">
    <form method="POST" action="?/save" class="entry-panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">Saisie rapide</p>
          <h2>Mardi courant</h2>
        </div>
        <button class="primary" type="submit">
          <Save size={18} />
          Enregistrer
        </button>
      </div>

      <div class="form-grid">
        <label>
          Date
          <input name="date" type="date" value={data.nextTuesday} required />
        </label>

        <label>
          Rapporteur
          <select name="buyerPersonId" required>
            {#each data.people as person}
              <option value={person.id} selected={person.id === data.suggestedBuyerIds[0]}>
                {person.name}{data.suggestedBuyerIds.includes(person.id) ? ' - suggere' : ''}
              </option>
            {/each}
          </select>
        </label>

        <label>
          Cout total
          <input name="totalCostEuros" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00" />
        </label>
      </div>

      <section class="subsection">
        <div class="subsection-title">
          <ShoppingBasket size={18} />
          <h3>Ce qui a ete ramene</h3>
          <span>{total(brought)} pieces</span>
        </div>
        <div class="pastry-grid">
          {#each data.pastries as pastry}
            {@const key = `brought-${pastry.id}`}
            <div class="counter-card" style:--accent={pastry.color}>
              <input type="hidden" name={key} value={brought[key]} />
              <span class="dot"></span>
              <strong>{pastry.name}</strong>
              <div class="stepper">
                <button type="button" aria-label={`Retirer ${pastry.name}`} onclick={() => change(brought, key, -1)}>
                  -
                </button>
                <output>{brought[key]}</output>
                <button type="button" aria-label={`Ajouter ${pastry.name}`} onclick={() => change(brought, key, 1)}>
                  +
                </button>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <section class="subsection">
        <div class="subsection-title">
          <Utensils size={18} />
          <h3>Consommation</h3>
          <span>{total(eaten)} pieces</span>
        </div>
        <div class="people-grid">
          {#each data.people as person}
            <div class="person-card" style:--accent={person.color}>
              <div class="person-card-header">
                <span class="avatar">{person.name.slice(0, 1)}</span>
                <strong>{person.name}</strong>
              </div>
              <div class="quick-buttons">
                {#each data.pastries as pastry}
                  {@const key = `eaten-${person.id}-${pastry.id}`}
                  <input type="hidden" name={key} value={eaten[key]} />
                  <div class="mini-counter">
                    <button
                      type="button"
                      aria-label={`Ajouter ${pastry.name} pour ${person.name}`}
                      onclick={() => change(eaten, key, 1)}
                    >
                      + {shortName(pastry.name)}
                    </button>
                    <span>{eaten[key]}</span>
                    <button type="button" aria-label={`Retirer ${pastry.name} pour ${person.name}`} onclick={() => change(eaten, key, -1)}>
                      -
                    </button>
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </section>

      <label class="note-field">
        <NotebookPen size={18} />
        Note du jour
        <textarea name="note" rows="3" placeholder="Ex: disparition totale a 10h12, test brioche valide..."></textarea>
      </label>
    </form>

    <aside class="dashboard">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">Dashboard</p>
          <h2>Vue courante</h2>
        </div>
      </div>

      <div class="kpi-grid">
        <article class="kpi">
          <Euro size={20} />
          <span>Depense totale</span>
          <strong>{formatCents(data.stats.totalCostCents)}</strong>
        </article>
        <article class="kpi">
          <ShoppingBasket size={20} />
          <span>Ramenees</span>
          <strong>{data.stats.totalBrought}</strong>
        </article>
        <article class="kpi">
          <Utensils size={20} />
          <span>Mangees</span>
          <strong>{data.stats.totalEaten}</strong>
        </article>
        <article class="kpi">
          <Trophy size={20} />
          <span>Star</span>
          <strong>{data.stats.favoritePastry?.name ?? 'A venir'}</strong>
        </article>
      </div>

      <section class="stats-card">
        <div class="subsection-title">
          <UsersRound size={18} />
          <h3>Classement equipe</h3>
        </div>
        <div class="bars">
          {#each data.stats.personStats as stat}
            {@const max = maximum(data.stats.personStats.map((item) => item.eatenCount))}
            <div class="bar-row" style:--accent={stat.color}>
              <div class="bar-label">
                <strong>{stat.name}</strong>
                <span>{stat.broughtCount} tours · {stat.eatenCount} mangees</span>
              </div>
              <div class="bar-track">
                <span style:width={`${(stat.eatenCount / max) * 100}%`}></span>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <section class="stats-card">
        <div class="subsection-title">
          <ShoppingBasket size={18} />
          <h3>Mix viennoiseries</h3>
        </div>
        <div class="pastry-stats">
          {#each data.stats.pastryStats as stat}
            {@const max = maximum(data.stats.pastryStats.map((item) => item.broughtCount))}
            <div class="pastry-stat" style:--accent={stat.color}>
              <span class="dot"></span>
              <div>
                <strong>{stat.name}</strong>
                <span>{stat.broughtCount} ramenees · {stat.eatenCount} mangees</span>
              </div>
              <meter min="0" max={max} value={stat.broughtCount}></meter>
            </div>
          {/each}
        </div>
      </section>

      <section class="stats-card">
        <div class="subsection-title">
          <CalendarDays size={18} />
          <h3>Derniers mardis</h3>
          <span>{data.stats.eventCount} total</span>
        </div>
        {#if data.stats.recentEvents.length === 0}
          <p class="empty">Aucun mardi enregistre pour l'instant.</p>
        {:else}
          <div class="recent-list">
            {#each data.stats.recentEvents as event}
              <article>
                <strong>{event.date} · {event.buyerName}</strong>
                <span>{event.broughtCount} ramenees, {event.eatenCount} mangees, {formatCents(event.totalCostCents)}</span>
                {#if event.note}
                  <p>{event.note}</p>
                {/if}
              </article>
            {/each}
          </div>
        {/if}
      </section>
    </aside>
  </section>
</main>
