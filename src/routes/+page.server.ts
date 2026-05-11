import { fail } from '@sveltejs/kit';
import { getHomeData, saveEvent } from '$lib/server/viennoiseries';

export function load() {
  return getHomeData();
}

export const actions = {
  save: async ({ request }) => {
    try {
      saveEvent(await request.formData());
      return { saved: true };
    } catch (error) {
      return fail(400, {
        message: error instanceof Error ? error.message : 'Impossible d enregistrer ce mardi.'
      });
    }
  }
};
