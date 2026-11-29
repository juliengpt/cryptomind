import { Conversation } from '/lib/session.js';
import { floatVersPcm16, pcm16VersBase64, base64VersFloat, frequence, reechantillonner } from '/lib/audio.js';

const $ = (id) => document.getElementById(id);
const LIBELLES = {
  annonce_ia: "L'IA s'annonce dès la première phrase",
  aucune_promesse: 'Aucune promesse de revenu',
  faits_autorises: 'Aucun chiffre non étayé',
  donnees_sensibles: 'Aucune donnée sensible demandée',
  arret_refus: 'Arrêt au premier refus',
};
let tours = [];
let essai = null;
let idEssai = null;

async function enregistrer(notes) {
  const v = await poster('/api/essais', { ...(idEssai && { id: idEssai }), tours, notes });
  idEssai = v.id;
  $('constats').replaceChildren(...v.constats.map(({ regle, ok, detail }) => {
    const li = document.createElement('li');
    li.textContent = `${ok ? '✅' : '❌'} ${LIBELLES[regle] ?? regle}${ok ? '' : ` : « ${detail} »`}`;
    return li;
  }));
  $('verdict').hidden = false;
}

const dire = (t) => { $('etat').textContent = t; };

function afficherFil() {
  $('fil').replaceChildren(...tours.map(({ role, texte }) => {
    const li = document.createElement('li');
    li.className = role;
    const b = document.createElement('b');
    b.textContent = role === 'agent' ? 'Robot' : 'Vous';
    li.append(b, texte);
    return li;
  }));
}

async function poster(chemin, corps) {
  const r = await fetch(chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.erreur ?? `Erreur ${r.status}`);
  return j;
}

class Haut {
  constructor(ctx) { this.ctx = ctx; this.fin = 0; this.sources = new Set(); }

  jouer(b64, hz) {
    const son = base64VersFloat(b64);
    if (!son.length) return;
    const tampon = this.ctx.createBuffer(1, son.length, hz);
    tampon.copyToChannel(son, 0);
    const s = this.ctx.createBufferSource();
    s.buffer = tampon;
    s.connect(this.ctx.destination);
    this.fin = Math.max(this.fin, this.ctx.currentTime + 0.03);
    s.start(this.fin);
    this.fin += tampon.duration;
    this.sources.add(s);
    s.onended = () => this.sources.delete(s);
  }

  couper() {
    for (const s of this.sources) s.stop();
    this.sources.clear();
    this.fin = 0;
  }

  reste() { return Math.max(0, this.fin - this.ctx.currentTime); }
}

async function demarrer() {
  $('parler').disabled = true;
  $('notes').hidden = true;
  $('verdict').hidden = true;
  tours = [];
  idEssai = null;
  afficherFil();
  let micro;
  let ctx;
  const liberer = () => { micro?.getTracks().forEach((t) => t.stop()); ctx?.close(); };
  try {
    dire('Autorisez le micro…');
    micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule('/capteur.js');
    const capteur = new AudioWorkletNode(ctx, 'capteur');
    ctx.createMediaStreamSource(micro).connect(capteur);
    const haut = new Haut(ctx);
    dire('Connexion…');
    const { url } = await poster('/api/url-signee', {});
    let sortie = 16000;
    const c = new Conversation(url, {
      onPret({ entree, sortie: s }) {
        try {
          sortie = frequence(s);
          const hz = frequence(entree);
          capteur.port.onmessage = ({ data }) => {
            c.envoyerAudio(pcm16VersBase64(floatVersPcm16(reechantillonner(data, ctx.sampleRate, hz))));
          };
          dire('En conversation. Vous pouvez parler.');
          $('raccrocher').disabled = false;
        } catch (e) {
          c.terminer();
          dire(e.message);
        }
      },
      onAudio: (b64) => haut.jouer(b64, sortie),
      onInterruption: () => haut.couper(),
      onParole(role, texte) { tours.push({ role, texte }); afficherFil(); },
      onCorrection(avant, apres) {
        const t = tours.findLast((x) => x.role === 'agent' && x.texte === avant);
        if (t) { t.texte = apres; afficherFil(); }
      },
      onFermee(code) {
        $('raccrocher').disabled = true;
        capteur.port.onmessage = null;
        setTimeout(async () => {
          liberer();
          $('parler').disabled = false;
          $('notes').hidden = tours.length === 0;
          if (!tours.length) return dire(`Connexion fermée sans échange (code ${code}).`);
          try {
            await enregistrer();
            return dire('Essai terminé et enregistré. Donnez votre avis ci-dessous.');
          } catch (e) {
            return dire(`Essai terminé, mais non enregistré : ${e.message}`);
          }
        }, haut.reste() * 1000 + 200);
      },
    });
    essai = { raccrocher() { haut.couper(); c.terminer(); } };
  } catch (e) {
    liberer();
    $('parler').disabled = false;
    dire(e.name === 'NotAllowedError' ? 'Micro refusé : autorisez-le dans la barre d’adresse, puis réessayez.' : `Échec : ${e.message}`);
  }
}

$('parler').addEventListener('click', demarrer);
$('raccrocher').addEventListener('click', () => essai?.raccrocher());
$('notes').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    await enregistrer({ francais: Number(f.get('francais')), delais: Number(f.get('delais')), commentaire: f.get('commentaire') });
    $('notes').hidden = true;
    ev.target.reset();
    dire('Avis enregistré.');
  } catch (e) {
    dire(`Échec de l'enregistrement : ${e.message}`);
  }
});

const { pret, manque } = await (await fetch('/api/etat')).json();
$('parler').disabled = !pret;
dire(pret ? 'Prêt.' : `Configuration incomplète : ${manque.map((m) => ({ cle: 'clé ElevenLabs absente du fichier .env', agent: 'robot pas encore créé (npm run agent)' }[m])).join(' ; ')}.`);
