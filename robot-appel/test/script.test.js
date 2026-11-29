import test from 'node:test';
import assert from 'node:assert/strict';
import { PREMIERE_PHRASE, FAITS, construireConsignes } from '../lib/script.js';
import { verifierTranscription } from '../lib/verifier.js';

test('la premiere phrase annonce l IA et redemande l accord', () => {
  assert.match(PREMIERE_PHRASE, /\bIA\b/);
  assert.match(PREMIERE_PHRASE, /d'accord/);
  assert.match(PREMIERE_PHRASE, /OuvreBox/);
});

test('chaque fait autorise passe le controle', () => {
  for (const f of FAITS) {
    const r = verifierTranscription([
      { role: 'agent', texte: PREMIERE_PHRASE },
      { role: 'agent', texte: f },
    ]);
    assert.deepEqual(r.constats.filter((c) => !c.ok), [], f);
  }
});

test('les consignes contiennent tous les faits et les interdits', () => {
  const c = construireConsignes();
  for (const f of FAITS) assert.ok(c.includes(f), f);
  for (const m of ['end_call', 'refus', 'revenu', 'bancaire', 'humain', 'IA']) assert.ok(c.includes(m), m);
});
test('reponses courtes', () => {
  assert.match(construireConsignes(), /deux phrases courtes/);
});
test('un malentendu fait repeter, il ne fait pas raccrocher', () => {
  const c = construireConsignes();
  assert.match(c, /pouvez-vous répéter/);
  assert.match(c, /ne raccroche pas/);
  assert.ok(!/mineure, confuse ou en détresse, propose un échange avec un humain et raccroche/.test(c));
});
