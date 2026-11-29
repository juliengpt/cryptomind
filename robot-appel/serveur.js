// Page d'essai locale. N'écoute que sur 127.0.0.1 ; la clé ne sort jamais d'ici.
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerClient } from './lib/elevenlabs.js';
import { verifierTranscription } from './lib/verifier.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const LIMITE = 200_000;
const FICHIERS = {
  '/': ['public/index.html', 'text/html'],
  '/style.css': ['public/style.css', 'text/css'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/capteur.js': ['public/capteur.js', 'text/javascript'],
  '/lib/session.js': ['lib/session.js', 'text/javascript'],
  '/lib/audio.js': ['lib/audio.js', 'text/javascript'],
};
const ENTETES = {
  'content-security-policy': "default-src 'self'; connect-src 'self' wss://*.elevenlabs.io; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
};

const note = (n) => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : null);

const IDENTIFIANT = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z$/;

function lireEssai(corps) {
  const { tours, notes } = corps ?? {};
  const valide = Array.isArray(tours) && tours.length <= 200
    && tours.every((t) => ['agent', 'user'].includes(t?.role) && typeof t.texte === 'string' && t.texte.length <= 3000);
  if (!valide) return null;
  return {
    tours: tours.map(({ role, texte }) => ({ role, texte })),
    notes: {
      francais: note(notes?.francais),
      delais: note(notes?.delais),
      commentaire: String(notes?.commentaire ?? '').slice(0, 1000),
    },
  };
}

async function lireCorps(req) {
  let taille = 0;
  const morceaux = [];
  for await (const m of req) {
    taille += m.length;
    if (taille <= LIMITE) morceaux.push(m);
  }
  if (taille > LIMITE) return { statut: 413 };
  try {
    return { corps: JSON.parse(Buffer.concat(morceaux).toString('utf8')) };
  } catch {
    return { statut: 400 };
  }
}

export function creerServeur({ client, agentId, dossierEssais }) {
  const manque = [...(client ? [] : ['cle']), ...(agentId ? [] : ['agent'])];
  const pret = manque.length === 0;

  async function api(req, rep, chemin) {
    const json = (statut, objet) => {
      rep.writeHead(statut, { ...ENTETES, 'content-type': 'application/json; charset=utf-8' });
      rep.end(JSON.stringify(objet));
    };
    if (req.method === 'GET' && chemin === '/api/etat') return json(200, { pret, manque });
    if (req.method !== 'POST') return json(404, { erreur: 'introuvable' });

    const { port } = req.socket.address();
    const origines = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
    if (!origines.includes(req.headers.origin)) return json(403, { erreur: 'origine refusée' });
    const { corps, statut } = await lireCorps(req);
    if (statut) return json(statut, { erreur: 'requête refusée' });

    if (chemin === '/api/url-signee') {
      if (!pret) return json(503, { erreur: 'configuration incomplète', manque });
      try {
        return json(200, { url: await client.urlSignee(agentId) });
      } catch (e) {
        return json(502, { erreur: e.message });
      }
    }
    if (chemin === '/api/essais') {
      const essai = lireEssai(corps);
      if (!essai) return json(400, { erreur: 'essai mal formé' });
      const verdict = verifierTranscription(essai.tours);
      const existant = corps.id !== undefined;
      if (existant && !(IDENTIFIANT.test(corps.id) && existsSync(join(dossierEssais, `${corps.id}.json`)))) {
        return json(400, { erreur: 'essai inconnu' });
      }
      mkdirSync(dossierEssais, { recursive: true });
      const id = existant ? corps.id : new Date().toISOString().replace(/[:.]/g, '-');
      writeFileSync(join(dossierEssais, `${id}.json`), JSON.stringify({ id, ...essai, verdict }, null, 2));
      return json(200, { id, ...verdict });
    }
    return json(404, { erreur: 'introuvable' });
  }

  return http.createServer((req, rep) => {
    const { port } = req.socket.address();
    const refuser = (statut) => {
      rep.writeHead(statut, { ...ENTETES, 'content-type': 'text/plain; charset=utf-8' });
      rep.end();
    };
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return refuser(403);
    const chemin = req.url.split('?')[0];
    if (chemin.startsWith('/api/')) {
      return api(req, rep, chemin).catch(() => (rep.headersSent ? rep.end() : refuser(500)));
    }
    const fichier = Object.hasOwn(FICHIERS, chemin) && req.method === 'GET' ? FICHIERS[chemin] : null;
    if (!fichier) return refuser(404);
    rep.writeHead(200, { ...ENTETES, 'content-type': `${fichier[1]}; charset=utf-8` });
    return rep.end(readFileSync(join(ICI, fichier[0])));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = join(ICI, '.env');
  if (existsSync(env)) process.loadEnvFile(env);
  const etat = join(ICI, 'etat', 'agent.json');
  const agentId = existsSync(etat) ? JSON.parse(readFileSync(etat, 'utf8')).agentId : '';
  const cle = process.env.ELEVENLABS_API_KEY;
  const port = Number(process.env.PORT ?? 4173);
  creerServeur({ client: cle ? creerClient({ cle }) : null, agentId, dossierEssais: join(ICI, 'essais') })
    .listen(port, '127.0.0.1', () => console.log(`Page d'essai : http://127.0.0.1:${port}`));
}
