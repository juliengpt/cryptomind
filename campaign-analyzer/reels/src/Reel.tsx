import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Reel vertical de 18 s, rendu par code.
 *
 * Le découpage suit la façon dont on regarde un reel : l'accroche doit avoir
 * frappé avant la deuxième seconde, sinon la personne a déjà fait défiler.
 * D'où une accroche plein écran d'entrée, la photo ensuite, et l'appel à
 * l'action seulement à la fin.
 *
 * La photo bouge en permanence (zoom lent) : une image fixe dans un reel
 * ressemble à une erreur de chargement et fait fuir.
 */

export type ReelProps = {
  image: string;
  accroche: string;
  ligne2: string;
  ligne3: string;
};

const VERT_SOMBRE = '#0F2A1A';
const VERT = '#245B3A';
const CREME = '#F5EDE0';

const TITRE = '"Arial Black", Arial, sans-serif';
const TEXTE = 'Arial, Helvetica, sans-serif';

/** Apparition : monte de 40 px en s'opacifiant, sur 12 images. */
const entree = (frame: number, debut: number) => ({
  opacity: interpolate(frame, [debut, debut + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
  transform: `translateY(${interpolate(frame, [debut, debut + 12], [40, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })}px)`,
});

export const Reel: React.FC<ReelProps> = ({ image, accroche, ligne2, ligne3 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Repères, en images (30 par seconde)
  const FIN_ACCROCHE = 75;   // 2,5 s
  const DEBUT_FIN = 405;     // 13,5 s

  // Zoom lent et continu sur la photo.
  const zoom = interpolate(frame, [0, durationInFrames], [1.08, 1.22]);

  // Le voile s'assombrit quand du texte arrive par-dessus la photo.
  const voile = interpolate(frame, [FIN_ACCROCHE, FIN_ACCROCHE + 20], [0.15, 0.45], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const sortieAccroche = interpolate(frame, [FIN_ACCROCHE - 15, FIN_ACCROCHE], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const apparitionFin = interpolate(frame, [DEBUT_FIN, DEBUT_FIN + 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ backgroundColor: VERT_SOMBRE }}>
      <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
        <Img src={staticFile(image)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>

      <AbsoluteFill style={{ backgroundColor: `rgba(10,22,15,${voile})` }} />

      {/* 1. Accroche plein écran, sur fond plein : elle doit être lue avant la photo. */}
      <AbsoluteFill
        style={{
          backgroundColor: VERT_SOMBRE,
          opacity: sortieAccroche,
          justifyContent: 'center',
          padding: '0 90px',
        }}
      >
        <div
          style={{
            ...entree(frame, 6),
            fontFamily: TITRE,
            fontSize: 108,
            lineHeight: 1.08,
            color: CREME,
            letterSpacing: '-0.02em',
          }}
        >
          {accroche}
        </div>
        <div
          style={{
            ...entree(frame, 26),
            marginTop: 36,
            width: 120,
            height: 8,
            borderRadius: 4,
            backgroundColor: VERT,
          }}
        />
      </AbsoluteFill>

      {/* 2. Les deux phrases, posées sur la photo. */}
      <AbsoluteFill style={{ justifyContent: 'flex-end', padding: '0 90px 420px' }}>
        <div
          style={{
            ...entree(frame, FIN_ACCROCHE + 10),
            opacity: Math.min(
              entree(frame, FIN_ACCROCHE + 10).opacity,
              interpolate(frame, [DEBUT_FIN - 20, DEBUT_FIN], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              })
            ),
            fontFamily: TITRE,
            fontSize: 72,
            lineHeight: 1.15,
            color: CREME,
          }}
        >
          {ligne2}
        </div>
        <div
          style={{
            ...entree(frame, 200),
            opacity: Math.min(
              entree(frame, 200).opacity,
              interpolate(frame, [DEBUT_FIN - 20, DEBUT_FIN], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              })
            ),
            marginTop: 28,
            fontFamily: TEXTE,
            fontSize: 46,
            lineHeight: 1.3,
            color: 'rgba(245,237,224,0.92)',
          }}
        >
          {ligne3}
        </div>
      </AbsoluteFill>

      {/* 3. Carte de fin : appel à l'action et avertissement. */}
      <AbsoluteFill
        style={{
          backgroundColor: VERT_SOMBRE,
          opacity: apparitionFin,
          justifyContent: 'center',
          alignItems: 'center',
          padding: '0 90px',
        }}
      >
        <div style={{ fontFamily: TEXTE, fontSize: 40, color: 'rgba(245,237,224,0.75)', marginBottom: 28 }}>
          Un conseiller vous rappelle
        </div>
        <div style={{ fontFamily: TITRE, fontSize: 92, color: CREME, textAlign: 'center', lineHeight: 1.1 }}>
          sous 24 h ouvrées
        </div>
        <div
          style={{
            marginTop: 56,
            padding: '28px 62px',
            borderRadius: 999,
            backgroundColor: CREME,
            fontFamily: TITRE,
            fontSize: 48,
            color: VERT_SOMBRE,
          }}
        >
          Être rappelé
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: 160,
            left: 90,
            right: 90,
            textAlign: 'center',
            fontFamily: TEXTE,
            fontSize: 30,
            lineHeight: 1.4,
            color: 'rgba(245,237,224,0.65)',
          }}
        >
          Investir comporte un risque de perte en capital.
          <br />
          Contenu pédagogique — ni conseil en investissement, ni recommandation.
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
