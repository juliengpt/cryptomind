const BASE = 'https://api.elevenlabs.io';

const estFrancais = (l) => /^(fr|french|français)([-_].*)?$/i.test(l ?? '');

export function creerClient({ cle, fetch: requete = globalThis.fetch }) {
  if (!cle) throw new Error('ELEVENLABS_API_KEY manque dans robot-appel/.env');

  async function appeler(methode, chemin, corps) {
    const r = await requete(BASE + chemin, {
      method: methode,
      headers: { 'xi-api-key': cle, ...(corps && { 'content-type': 'application/json' }) },
      body: corps && JSON.stringify(corps),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) {
      const detail = (await r.text()).replaceAll(cle, '***').slice(0, 400);
      throw new Error(`ElevenLabs a répondu ${r.status} : ${detail}`);
    }
    return r.json();
  }

  return {
    async urlSignee(agentId) {
      const q = new URLSearchParams({ agent_id: agentId });
      return (await appeler('GET', `/v1/convai/conversation/get-signed-url?${q}`)).signed_url;
    },
    async creerAgent(corps) {
      return (await appeler('POST', '/v1/convai/agents/create', corps)).agent_id;
    },
    async majAgent(id, corps) {
      await appeler('PATCH', `/v1/convai/agents/${encodeURIComponent(id)}`, corps);
    },
    async voixFrancaises() {
      const voix = [];
      let jeton;
      do {
        const q = new URLSearchParams({ page_size: '100', ...(jeton && { next_page_token: jeton }) });
        const page = await appeler('GET', `/v2/voices?${q}`);
        for (const v of page.voices) {
          // « Vérifiée en français » ne suffit pas : ces voix gardent souvent un accent étranger.
          if (estFrancais(v.labels?.language)) {
            voix.push({ id: v.voice_id, nom: v.name, genre: v.labels.gender ?? '', accent: v.labels.accent ?? '' });
          }
        }
        jeton = page.has_more ? page.next_page_token : undefined;
      } while (jeton);
      return voix;
    },
  };
}
