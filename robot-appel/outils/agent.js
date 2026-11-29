// Crée le robot d'essai chez ElevenLabs, ou le met à jour s'il existe déjà.
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { creerClient } from '../lib/elevenlabs.js';
import { construireAgent } from '../lib/agent.js';

const chemin = (c) => fileURLToPath(new URL(c, import.meta.url));
if (existsSync(chemin('../.env'))) process.loadEnvFile(chemin('../.env'));
const { ELEVENLABS_API_KEY: cle, ELEVENLABS_VOIX: voix, ELEVENLABS_LLM: llm, ELEVENLABS_MODELE_VOIX: modeleVoix } = process.env;
const etat = chemin('../etat/agent.json');
try {
  const client = creerClient({ cle });
  const corps = construireAgent({ voix, llm: llm || undefined, modeleVoix: modeleVoix || undefined });
  if (existsSync(etat)) {
    await client.majAgent(JSON.parse(readFileSync(etat, 'utf8')).agentId, corps);
    console.log('Robot mis à jour.');
  } else {
    const agentId = await client.creerAgent(corps);
    mkdirSync(chemin('../etat'), { recursive: true });
    writeFileSync(etat, JSON.stringify({ agentId }, null, 2));
    console.log('Robot créé.');
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
