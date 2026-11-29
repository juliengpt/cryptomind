import { PREMIERE_PHRASE, construireConsignes } from './script.js';

// Modèles vocaux documentés comme parlant français (docs ElevenLabs, 24/11/2026).
const MODELES_FRANCAIS = new Set([
  'eleven_v4', 'eleven_v4_turbo', 'eleven_v3_conversational', 'eleven_multilingual_v2', 'eleven_flash_v2_5',
]);

export function construireAgent({ voix, llm = 'claude-haiku-5-5', modeleVoix = 'eleven_v4_turbo' }) {
  if (!voix) throw new Error('Voix manquante : renseignez ELEVENLABS_VOIX dans .env (voir npm run voix).');
  if (!MODELES_FRANCAIS.has(modeleVoix)) throw new Error(`Le modèle vocal ${modeleVoix} ne parle pas français.`);
  return {
    name: 'OuvreBox - essai rappel (etape 1)',
    conversation_config: {
      agent: {
        first_message: PREMIERE_PHRASE,
        disable_first_message_interruptions: true,
        language: 'fr',
        prompt: {
          prompt: construireConsignes(),
          llm,
          temperature: 0,
          built_in_tools: { end_call: { name: 'end_call', params: { system_tool_type: 'end_call' } } },
        },
      },
      tts: { model_id: modeleVoix, voice_id: voix, expressive_mode: false },
      vad: { background_voice_detection: true },
      conversation: { max_duration_seconds: 300 },
      turn: {
        turn_timeout: 7,
        silence_end_call_timeout: 30,
        turn_eagerness: 'normal',
        soft_timeout_config: { timeout_seconds: 3, message: 'Un instant, je réfléchis.' },
      },
    },
    platform_settings: {
      auth: { enable_auth: true },
      privacy: { record_voice: false, retention_days: 7 },
    },
  };
}
