import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as loadAnton } from '@remotion/google-fonts/Anton';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';

const { fontFamily: ANTON } = loadAnton();
const { fontFamily: INTER } = loadInter();

/**
 * Version 2 des reels. Trois reproches à la version 1, trois réponses :
 *
 *  - « ça ne bouge pas assez au début » : plus de carte de titre fixe. On ouvre
 *    directement sur un gros plan déjà en mouvement, et l'accroche arrive mot par
 *    mot par-dessus. La première seconde porte enfin quelque chose.
 *  - « c'est moche » : la photo n'est plus montrée telle quelle. Elle est recadrée
 *    serré, désaturée et teintée en vert de marque, avec du grain. Elle devient une
 *    matière, pas une photo de banque d'images.
 *  - « la typo est fade » : Anton pour les titres, condensé et lourd ; Inter pour le
 *    reste. Plus d'Arial.
 *
 * Les blocs de couleur qui balayent l'écran donnent le rythme entre les phrases :
 * c'est ce qui manquait le plus à la version 1, où tout se faisait en fondu.
 */

export type ReelV2Props = {
  image: string;
  motsAccroche: string[];
  ligne2: string;
  ligne3: string;
};

const VERT_NUIT = '#0B1F14';
const VERT = '#1E7A4B';
const CREME = '#F2EADF';

/** Balayage d'un bloc de couleur, de bas en haut. */
const balayage = (frame: number, debut: number, fps: number) => {
  const p = spring({ frame: frame - debut, fps, config: { damping: 200, mass: 0.6 } });
  return { transform: `translateY(${interpolate(p, [0, 1], [100, 0])}%)` };
};

export const ReelV2: React.FC<ReelV2Props> = ({ image, motsAccroche, ligne2, ligne3 }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const BLOC2 = 150;   // 5 s
  const BLOC3 = 300;   // 10 s
  const FIN = 420;     // 14 s

  // La photo bouge dès la première image, et le recadrage se desserre lentement.
  const zoom = interpolate(frame, [0, durationInFrames], [1.45, 1.12]);
  const glisse = interpolate(frame, [0, durationInFrames], [-4, 4]);

  return (
    <AbsoluteFill style={{ backgroundColor: VERT_NUIT }}>
      {/* Photo traitée : désaturée, contrastée, teintée. */}
      <AbsoluteFill
        style={{
          transform: `scale(${zoom}) translateX(${glisse}%)`,
          filter: 'grayscale(0.85) contrast(1.25) brightness(0.72)',
        }}
      >
        <Img src={staticFile(image)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: VERT, mixBlendMode: 'color', opacity: 0.55 }} />
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, rgba(11,31,20,0.1) 0%, rgba(11,31,20,0.85) 72%, ${VERT_NUIT} 100%)`,
        }}
      />

      {/* Accroche, mot par mot, dès la 6e image. */}
      <AbsoluteFill style={{ justifyContent: 'center', padding: '0 80px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 24px' }}>
          {motsAccroche.map((mot, i) => {
            const debut = 6 + i * 7;
            const p = spring({ frame: frame - debut, fps, config: { damping: 14, mass: 0.5 } });
            const sortie = interpolate(frame, [BLOC2 - 14, BLOC2], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return (
              <span
                key={i}
                style={{
                  fontFamily: ANTON,
                  fontSize: 118,
                  lineHeight: 1.02,
                  color: CREME,
                  textTransform: 'uppercase',
                  letterSpacing: '0.01em',
                  opacity: p * sortie,
                  transform: `translateY(${interpolate(p, [0, 1], [70, 0])}px)`,
                }}
              >
                {mot}
              </span>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Bloc 2 : phrase sur bandeau crème qui monte. */}
      {frame >= BLOC2 && frame < BLOC3 + 20 && (
        <AbsoluteFill style={{ justifyContent: 'flex-end', paddingBottom: 300 }}>
          <div
            style={{
              ...balayage(frame, BLOC2, fps),
              backgroundColor: CREME,
              padding: '54px 80px',
              opacity: interpolate(frame, [BLOC3, BLOC3 + 20], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }),
            }}
          >
            <div style={{ fontFamily: ANTON, fontSize: 82, lineHeight: 1.06, color: VERT_NUIT, textTransform: 'uppercase' }}>
              {ligne2}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {/* Bloc 3 : précision, en Inter. */}
      {frame >= BLOC3 && (
        <AbsoluteFill style={{ justifyContent: 'flex-end', paddingBottom: 320, padding: '0 80px 320px' }}>
          <div
            style={{
              ...balayage(frame, BLOC3, fps),
              fontFamily: INTER,
              fontWeight: 600,
              fontSize: 52,
              lineHeight: 1.28,
              color: CREME,
              opacity: interpolate(frame, [FIN - 16, FIN], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }),
            }}
          >
            {ligne3}
          </div>
        </AbsoluteFill>
      )}

      {/* Carte de fin. */}
      {frame >= FIN && (
        <AbsoluteFill
          style={{
            ...balayage(frame, FIN, fps),
            backgroundColor: VERT_NUIT,
            justifyContent: 'center',
            alignItems: 'center',
            padding: '0 80px',
          }}
        >
          <div style={{ fontFamily: INTER, fontSize: 38, color: 'rgba(242,234,223,0.7)', marginBottom: 20 }}>
            Un conseiller vous rappelle
          </div>
          <div
            style={{
              fontFamily: ANTON,
              fontSize: 128,
              color: CREME,
              textAlign: 'center',
              lineHeight: 0.98,
              textTransform: 'uppercase',
            }}
          >
            sous 24 h
          </div>
          <div style={{ marginTop: 44, padding: '26px 58px', borderRadius: 4, backgroundColor: VERT, fontFamily: ANTON, fontSize: 46, color: CREME, textTransform: 'uppercase' }}>
            Être rappelé
          </div>
          <div
            style={{
              position: 'absolute',
              bottom: 150,
              left: 80,
              right: 80,
              textAlign: 'center',
              fontFamily: INTER,
              fontSize: 27,
              lineHeight: 1.45,
              color: 'rgba(242,234,223,0.55)',
            }}
          >
            Investir comporte un risque de perte en capital. Contenu pédagogique — ni conseil en
            investissement, ni recommandation.
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
