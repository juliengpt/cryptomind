import test from 'node:test';
import assert from 'node:assert/strict';
import { creerClient } from '../lib/elevenlabs.js';

function faux(reponses) {
  const appels = [];
  const f = async (url, o = {}) => {
    appels.push({ url: String(url), ...o });
    const r = reponses.shift();
    return new Response(JSON.stringify(r.corps ?? {}), { status: r.statut ?? 200 });
  };
  return { f, appels };
}

test('cle obligatoire', () => {
  assert.throws(() => creerClient({ cle: '' }), /ELEVENLABS_API_KEY/);
});
test('url signee : bon chemin, cle en en-tete seulement', async () => {
  const { f, appels } = faux([{ corps: { signed_url: 'wss://s' } }]);
  assert.equal(await creerClient({ cle: 'K', fetch: f }).urlSignee('agent_1'), 'wss://s');
  assert.equal(appels[0].url, 'https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=agent_1');
  assert.equal(appels[0].headers['xi-api-key'], 'K');
});
test('creation puis mise a jour', async () => {
  const { f, appels } = faux([{ corps: { agent_id: 'a1' } }, { corps: { agent_id: 'a1' } }]);
  const c = creerClient({ cle: 'K', fetch: f });
  assert.equal(await c.creerAgent({ name: 'x' }), 'a1');
  await c.majAgent('a1', { name: 'y' });
  assert.deepEqual(
    appels.map((a) => [a.method, new URL(a.url).pathname]),
    [['POST', '/v1/convai/agents/create'], ['PATCH', '/v1/convai/agents/a1']],
  );
});
test('voix nativement francaises seulement, toutes pages', async () => {
  const { f, appels } = faux([
    {
      corps: {
        voices: [
          { voice_id: '1', name: 'A', labels: { language: 'fr' } },
          { voice_id: '2', name: 'B', labels: { language: 'en' } },
        ],
        has_more: true,
        next_page_token: 'p2',
      },
    },
    {
      corps: {
        voices: [{ voice_id: '3', name: 'C', labels: {}, verified_languages: [{ language: 'fr', accent: 'parisian' }] }, { voice_id: '4', name: 'D', labels: { language: 'fr', accent: 'parisian' } }],
        has_more: false,
      },
    },
  ]);
  const v = await creerClient({ cle: 'K', fetch: f }).voixFrancaises();
  assert.deepEqual(v.map((x) => x.id), ['1', '4']);
  assert.match(appels[1].url, /next_page_token=p2/);
});
test('erreur claire, sans la cle', async () => {
  const { f } = faux([{ statut: 401, corps: { detail: { message: 'bad key SECRET' } } }]);
  await assert.rejects(
    creerClient({ cle: 'SECRET', fetch: f }).urlSignee('a'),
    (e) => /401/.test(e.message) && !/SECRET/.test(e.message),
  );
});
