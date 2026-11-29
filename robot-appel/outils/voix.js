// Liste les voix du compte qui parlent français.
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { creerClient } from '../lib/elevenlabs.js';

const env = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);
try {
  const voix = await creerClient({ cle: process.env.ELEVENLABS_API_KEY }).voixFrancaises();
  if (voix.length) console.table(voix);
  else console.log('Aucune voix française dans ce compte : ajoutez-en une depuis la bibliothèque ElevenLabs.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
