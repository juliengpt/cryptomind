import test from 'node:test';
import assert from 'node:assert/strict';
import { construireAgent } from '../lib/agent.js';
import { PREMIERE_PHRASE, construireConsignes } from '../lib/script.js';

const a = construireAgent({ voix: 'v1' });

test('agent en francais, avec le script', () => {
  assert.equal(a.conversation_config.agent.language, 'fr');
  assert.equal(a.conversation_config.agent.first_message, PREMIERE_PHRASE);
  assert.equal(a.conversation_config.agent.prompt.prompt, construireConsignes());
  assert.equal(a.conversation_config.tts.voice_id, 'v1');
});
test('la premiere phrase ne peut pas etre interrompue', () => {
  assert.equal(a.conversation_config.agent.disable_first_message_interruptions, true);
});
test('agent prive, sans audio conserve, duree bornee', () => {
  assert.equal(a.platform_settings.auth.enable_auth, true);
  assert.equal(a.platform_settings.privacy.record_voice, false);
  assert.equal(a.platform_settings.privacy.retention_days, 7);
  assert.equal(a.conversation_config.conversation.max_duration_seconds, 300);
});
test('l agent sait raccrocher', () => {
  assert.equal(a.conversation_config.agent.prompt.built_in_tools.end_call.params.system_tool_type, 'end_call');
});
test('voix obligatoire', () => {
  assert.throws(() => construireAgent({}), /voix/i);
});
test('modele vocal sans francais refuse', () => {
  assert.throws(() => construireAgent({ voix: 'v1', modeleVoix: 'eleven_flash_v2' }), /fran/i);
});
test('les voix de fond sont filtrees et l attente est meublee en francais', () => {
  const c = a.conversation_config;
  assert.equal(c.vad.background_voice_detection, true);
  assert.equal(c.turn.soft_timeout_config.timeout_seconds, 3);
  assert.match(c.turn.soft_timeout_config.message, /instant/);
});
test('pas d indication de jeu dans les paroles', () => {
  assert.equal(a.conversation_config.tts.expressive_mode, false);
});
