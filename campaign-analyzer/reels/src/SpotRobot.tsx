import React from 'react';
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from 'remotion';
import { loadFont as loadAnton } from '@remotion/google-fonts/Anton';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';

const { fontFamily: ANTON } = loadAnton();
const { fontFamily: INTER } = loadInter();

/**
 * Spot « robot de trading », Capital Nexus.
 *
 * Les trois reproches faits à la version 1 des reels tiennent toujours, et
 * dictent le traitement ici :
 *  - « ça ne bouge pas assez au début » : aucune carte de titre. L'image bouge
 *    dès la frame 0 et le premier mot tombe à 0,35 s, sur la voix.
 *  - « c'est moche » : les photos ne sont PAS maltraitées cette fois. Elles sont
 *    bonnes — vignettage léger et grain, rien de plus. Les désaturer comme en V2
 *    servait à sauver du stock médiocre ; ici ça gâcherait la matière.
 *  - « la typo est fade » : Anton partout sur les sous-titres. Plus d'Arial.
 *
 * Les sous-titres ne sont pas décoratifs : l'essentiel du fil tourne sans le son.
 * La vidéo doit donc se comprendre entièrement en muet.
 */

const NAVY = '#0A1A2E';
const MINT = '#08FAE1';
const BLANC = '#FFFFFF';

const DEBUT = 0.35;

type Ligne = { f: string; d: number; c: string[]; gap: number; mint?: boolean };

/**
 * `c` = les sous-titres, découpés À LA MAIN sur des groupes de sens.
 * Un découpage automatique tous les N mots produit « TRADER PROFESSIONNEL EST »
 * ou « RESTENT SUR VOTRE » : en muet, le spectateur ne comprend plus rien.
 * Le texte affiché peut s'écarter un peu de la voix — il doit se lire, pas transcrire.
 */
const VO: Ligne[] = [
  { f: 'v1.mp3', d: 2.16, gap: 0.30, c: ["Vous n'avez pas envie", "d'apprendre à lire les marchés"] },
  { f: 'v2.mp3', d: 2.40, gap: 0.30, c: ["Et pas le temps", "de les suivre toute la journée"] },
  { f: 'v3.mp3', d: 5.44, gap: 0.30, c: ["Une stratégie conçue", "par un trader professionnel", "appliquée à votre place", "automatiquement"] },
  { f: 'v4.mp3', d: 3.20, gap: 0.55, c: ["Vous gardez la main", "Vos fonds restent sur votre compte"] },
  { f: 'v5.mp3', d: 3.84, gap: 0.35, mint: true, c: ["L'activation demande", "une mise de départ"] },
  // La dernière ligne tombe sur la carte de fin, qui porte déjà le message : pas de sous-titre.
  { f: 'v6.mp3', d: 3.84, gap: 0.00, c: [] },
];

// Départs absolus calculés depuis les durées réelles mesurées à l'ffprobe :
// caler les sous-titres à la main sur une voix générée, c'est garantir le décalage.
let curseur = DEBUT;
const LIGNES = VO.map((l) => {
  const start = curseur;
  curseur += l.d + l.gap;
  return { ...l, start };
});
const FIN_VOIX = LIGNES[5].start + LIGNES[5].d;
export const DUREE_S = FIN_VOIX + 1.8;

const PLANS = [
  { img: 's2.jpg', de: 0 },  // femme au téléphone — « pas envie d'apprendre »
  { img: 's4.jpg', de: 1 },  // jardin             — « pas le temps de suivre »
  { img: 's3.jpg', de: 2 },  // l'ordinateur       — le produit, la ligne la plus longue
  { img: 's1.jpg', de: 3 },  // terrasse           — « vous gardez la main » + la mise
];
const CARTE = LIGNES[5].start - 0.25;

const Grain: React.FC = () => (
  <AbsoluteFill style={{ opacity: 0.055, mixBlendMode: 'overlay', pointerEvents: 'none' }}>
    <svg width="100%" height="100%">
      <filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" /></filter>
      <rect width="100%" height="100%" filter="url(#g)" />
    </svg>
  </AbsoluteFill>
);

export const SpotRobot: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const s = frame / fps;
  const vertical = height / width > 1.4;

  const bornes = [0, ...PLANS.slice(1).map((p) => LIGNES[p.de].start - 0.15), CARTE];
  let planActif = 0;
  for (let i = 0; i < bornes.length - 1; i++) {
    if (s >= bornes[i] && s < bornes[i + 1]) planActif = i;
  }
  const enCarte = s >= CARTE;

  const bas = vertical ? 0.28 : 0.19;      // zone basse réservée aux sous-titres
  const yLegende = height * (1 - bas);

  return (
    <AbsoluteFill style={{ backgroundColor: NAVY }}>
      {!enCarte && PLANS.map((p, i) => {
        const de = bornes[i];
        const a = i + 1 < bornes.length ? bornes[i + 1] : CARTE;
        if (s < de - 0.4 || s > a + 0.4) return null;
        const local = (s - de) / Math.max(0.1, a - de);
        // Cadrage de départ différent à chaque plan : sinon le mouvement paraît mécanique.
        const sens = i % 2 === 0 ? 1 : -1;
        const zoom = interpolate(local, [0, 1], i % 2 === 0 ? [1.16, 1.02] : [1.03, 1.17]);
        const panX = interpolate(local, [0, 1], [-2.2 * sens, 2.2 * sens]);
        const fondu = interpolate(s, [de - 0.25, de + 0.05], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        return (
          <AbsoluteFill key={p.img} style={{ opacity: i === planActif ? fondu : 0 }}>
            <Img
              src={staticFile('robot/' + p.img)}
              style={{
                width: '100%', height: '100%', objectFit: 'cover',
                // Les photos sont en 4:5 : en 9:16 le recadrage doit privilégier le haut,
                // sinon les visages descendent sous les sous-titres.
                objectPosition: '50% 40%',
                transform: `scale(${zoom}) translateX(${panX}%)`,
                filter: 'contrast(1.06) saturate(1.04)',
              }}
            />
          </AbsoluteFill>
        );
      })}

      {/* Vignettage : rattache l'image au fond nuit et décolle les sous-titres. */}
      {!enCarte && (
        <AbsoluteFill style={{
          // Assombrir seulement là où le texte se pose. La version précédente
          // éteignait la moitié basse et gâchait des photos qui étaient bonnes.
          background: 'linear-gradient(to bottom, rgba(10,26,46,.32) 0%, rgba(10,26,46,0) 20%, rgba(10,26,46,0) 58%, rgba(10,26,46,.70) 86%, rgba(10,26,46,.92) 100%)',
        }} />
      )}
      <Grain />

      {/* Sous-titres : la vidéo doit se comprendre sans le son. */}
      {LIGNES.map((l, i) => {
        if (l.c.length === 0) return null;
        if (s < l.start || s > l.start + l.d + 0.12) return null;
        const g = l.c;
        const par = l.d / g.length;
        const idx = Math.min(g.length - 1, Math.floor((s - l.start) / par));
        const dedans = ((s - l.start) % par) / par;
        const pop = interpolate(dedans, [0, 0.18], [0.93, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
        const op = interpolate(dedans, [0, 0.14], [0, 1], { extrapolateRight: 'clamp' });
        return (
          <AbsoluteFill key={i}>
            <div style={{
              position: 'absolute', top: yLegende, left: '8%', width: '84%', textAlign: 'center',
              // Les groupes de sens sont plus longs que des paquets de trois mots :
              // la taille baisse et le texte a le droit de passer à la ligne.
              fontFamily: ANTON, fontSize: vertical ? 74 : 66, lineHeight: 1.08,
              letterSpacing: '-0.5px', color: l.mint ? MINT : BLANC,
              textTransform: 'uppercase',
              textShadow: '0 6px 34px rgba(0,0,0,.70), 0 2px 7px rgba(0,0,0,.55)',
              transform: `scale(${pop})`, opacity: op,
            }}>
              {g[idx]}
            </div>
          </AbsoluteFill>
        );
      })}

      {/* Carte de fin : l'avertissement de risque s'affiche, il n'est jamais lu. */}
      {enCarte && (() => {
        const e = interpolate(s, [CARTE, CARTE + 0.35], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const monte = interpolate(e, [0, 1], [34, 0]);
        return (
          <AbsoluteFill style={{
            backgroundColor: NAVY, justifyContent: 'center', alignItems: 'center',
            padding: '0 80px', opacity: e, transform: `translateY(${monte}px)`,
          }}>
            <div style={{ width: 96, height: 7, backgroundColor: MINT, marginBottom: 46 }} />
            <div style={{
              fontFamily: ANTON, fontSize: vertical ? 104 : 92, color: BLANC,
              textAlign: 'center', lineHeight: 1.04, textTransform: 'uppercase',
            }}>
              Laissez vos<br />coordonnées
            </div>
            <div style={{
              marginTop: 54, border: '3px solid ' + MINT, borderRadius: 20,
              padding: '26px 38px', fontFamily: INTER, fontWeight: 700,
              fontSize: vertical ? 38 : 34, color: MINT, textAlign: 'center',
            }}>
              Mise de départ requise<br />pour activer le robot
            </div>
            <div style={{
              marginTop: 46, fontFamily: INTER, fontSize: vertical ? 27 : 25,
              color: '#8FA8BD', textAlign: 'center', lineHeight: 1.45, maxWidth: 820,
            }}>
              Investir comporte un risque de perte en capital pouvant aller jusqu'à la
              totalité du montant investi. Aucune performance n'est garantie.
            </div>
          </AbsoluteFill>
        );
      })()}

      {LIGNES.map((l, i) => (
        <Sequence key={i} from={Math.round(l.start * fps)}>
          <Audio src={staticFile('robot/' + l.f)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
