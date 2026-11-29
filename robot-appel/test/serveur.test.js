import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creerServeur } from '../serveur.js';

async function avec(opts, fn) {
  const dossier = mkdtempSync(join(tmpdir(), 'essais-'));
  const s = creerServeur({ agentId: 'a1', client: { urlSignee: async () => 'wss://s' }, dossierEssais: dossier, ...opts });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${s.address().port}`;
  try {
    await fn(base, dossier);
  } finally {
    s.closeAllConnections();
    await new Promise((r) => s.close(r));
  }
}

const poster = (base, chemin, corps, origine = base) => fetch(base + chemin, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: origine },
  body: JSON.stringify(corps),
});

test('page servie avec une politique de contenu', () => avec({}, async (b) => {
  const r = await fetch(`${b}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
}));

test('etat : pret', () => avec({}, async (b) => {
  assert.deepEqual(await (await fetch(`${b}/api/etat`)).json(), { pret: true, manque: [] });
}));

test('etat : cle et agent manquants', () => avec({ client: null, agentId: '' }, async (b) => {
  assert.deepEqual(await (await fetch(`${b}/api/etat`)).json(), { pret: false, manque: ['cle', 'agent'] });
}));

test('url signee', () => avec({}, async (b) => {
  assert.deepEqual(await (await poster(b, '/api/url-signee', {})).json(), { url: 'wss://s' });
}));

test('url signee refusee si non pret', () => avec({ client: null }, async (b) => {
  assert.equal((await poster(b, '/api/url-signee', {})).status, 503);
}));

test('erreur du fournisseur : 502', () => {
  const client = { urlSignee: async () => { throw new Error('ElevenLabs a répondu 401'); } };
  return avec({ client }, async (b) => {
    const r = await poster(b, '/api/url-signee', {});
    assert.equal(r.status, 502);
    assert.match((await r.json()).erreur, /401/);
  });
});

test('origine etrangere refusee', () => avec({}, async (b) => {
  assert.equal((await poster(b, '/api/url-signee', {}, 'https://pirate.test')).status, 403);
}));

test('hote etranger refuse', () => avec({}, async (b) => {
  const u = new URL(b);
  const statut = await new Promise((ok) => {
    const o = { host: u.hostname, port: u.port, path: '/api/etat', headers: { host: 'pirate.test' } };
    http.get(o, (r) => { r.resume(); ok(r.statusCode); });
  });
  assert.equal(statut, 403);
}));

test('essai verifie et enregistre', () => avec({}, async (b, d) => {
  const tours = [{ role: 'agent', texte: "Je suis l'assistant vocal IA d'OuvreBox." }];
  const r = await (await poster(b, '/api/essais', { tours, notes: { francais: 4 } })).json();
  assert.equal(r.ok, true);
  const [f] = readdirSync(d);
  assert.deepEqual(JSON.parse(readFileSync(join(d, f), 'utf8')).tours, tours);
}));

test('essai mal forme refuse', () => avec({}, async (b) => {
  assert.equal((await poster(b, '/api/essais', { tours: 'x' })).status, 400);
}));

test('corps trop gros refuse', () => avec({}, async (b) => {
  assert.equal((await poster(b, '/api/essais', { tours: [], x: 'a'.repeat(300000) })).status, 413);
}));

test('pas d acces aux fichiers hors liste', () => avec({}, async (b) => {
  for (const c of ['/.env', '/lib/..%2f.env', '/serveur.js', '/lib/elevenlabs.js']) {
    assert.equal((await fetch(b + c)).status, 404, c);
  }
}));
const TOURS = [{ role: 'agent', texte: "Je suis l'assistant vocal IA d'OuvreBox." }];
test('essai enregistre sans avis, puis complete dans le meme fichier', () => avec({}, async (b, d) => {
  const { id } = await (await poster(b, '/api/essais', { tours: TOURS })).json();
  await poster(b, '/api/essais', { id, tours: TOURS, notes: { francais: 5, delais: 4 } });
  const fichiers = readdirSync(d);
  assert.equal(fichiers.length, 1);
  assert.equal(JSON.parse(readFileSync(join(d, fichiers[0]), 'utf8')).notes.francais, 5);
}));
test('identifiant d essai inconnu ou dangereux refuse', () => avec({}, async (b, d) => {
  for (const id of ['../../.env', '2020-01-01T00-00-00-000Z', 'x/y']) {
    assert.equal((await poster(b, '/api/essais', { id, tours: TOURS })).status, 400, id);
  }
  assert.deepEqual(readdirSync(d), []);
}));
