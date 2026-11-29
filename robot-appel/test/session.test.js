import test from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../lib/session.js';

class FauxSocket {
  constructor() { this.envois = []; this.readyState = 1; }
  send(m) { this.envois.push(JSON.parse(m)); }
  close() { this.readyState = 3; this.onclose?.({ code: 1000 }); }
  recevoir(o) { this.onmessage({ data: typeof o === 'string' ? o : JSON.stringify(o) }); }
}

function demarrer() {
  const s = new FauxSocket();
  const j = [];
  const note = (n) => (...a) => j.push([n, ...a]);
  const c = new Conversation('wss://x', {
    ouvrirSocket: () => s,
    onPret: note('pret'), onAudio: note('audio'), onParole: note('parole'),
    onCorrection: note('correction'), onInterruption: note('interruption'), onFermee: note('fermee'),
  });
  s.onopen();
  return { s, j, c };
}

const META = {
  type: 'conversation_initiation_metadata',
  conversation_initiation_metadata_event: {
    conversation_id: 'c1', agent_output_audio_format: 'pcm_16000', user_input_audio_format: 'pcm_16000',
  },
};

test('message d ouverture envoye', () => {
  assert.equal(demarrer().s.envois[0].type, 'conversation_initiation_client_data');
});
test('audio retenu tant que la conversation n est pas prete', () => {
  const { s, c } = demarrer();
  c.envoyerAudio('AAA');
  assert.equal(s.envois.length, 1);
  s.recevoir(META);
  c.envoyerAudio('AAA');
  assert.deepEqual(s.envois[1], { user_audio_chunk: 'AAA' });
});
test('formats transmis', () => {
  const { s, j } = demarrer();
  s.recevoir(META);
  assert.deepEqual(j[0], ['pret', { id: 'c1', entree: 'pcm_16000', sortie: 'pcm_16000' }]);
});
test('ping suivi d un pong', () => {
  const { s } = demarrer();
  s.recevoir({ type: 'ping', ping_event: { event_id: 7 } });
  assert.deepEqual(s.envois.at(-1), { type: 'pong', event_id: 7 });
});
test('paroles des deux cotes', () => {
  const { s, j } = demarrer();
  s.recevoir({ type: 'user_transcript', user_transcription_event: { user_transcript: 'oui', event_id: 1 } });
  s.recevoir({ type: 'agent_response', agent_response_event: { agent_response: 'bien', event_id: 2 } });
  assert.deepEqual(j, [['parole', 'user', 'oui'], ['parole', 'agent', 'bien']]);
});
test('correction apres coupure', () => {
  const { s, j } = demarrer();
  s.recevoir({
    type: 'agent_response_correction',
    agent_response_correction_event: { original_agent_response: 'abc', corrected_agent_response: 'a' },
  });
  assert.deepEqual(j, [['correction', 'abc', 'a']]);
});
test('audio perime ignore apres interruption', () => {
  const { s, j } = demarrer();
  s.recevoir({ type: 'interruption', interruption_event: { event_id: 5 } });
  s.recevoir({ type: 'audio', audio_event: { audio_base_64: 'OLD', event_id: 5 } });
  s.recevoir({ type: 'audio', audio_event: { audio_base_64: 'NEW', event_id: 6 } });
  assert.deepEqual(j, [['interruption', 5], ['audio', 'NEW', 6]]);
});
test('message illisible ou inconnu ignore', () => {
  const { s, j } = demarrer();
  s.recevoir('pas du json');
  s.recevoir({ type: 'autre' });
  assert.deepEqual(j, []);
});
test('fermeture signalee, plus aucun envoi', () => {
  const { s, j, c } = demarrer();
  s.recevoir(META);
  c.terminer();
  c.envoyerAudio('AAA');
  assert.deepEqual(j.at(-1), ['fermee', 1000]);
  assert.equal(s.envois.length, 1);
});
