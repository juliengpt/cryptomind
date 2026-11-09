import React from 'react';
import { Composition } from 'remotion';
import { Reel, ReelProps } from './Reel';
import { ReelV2 } from './ReelV2';
import { SpotRobot, DUREE_S } from './SpotRobot';

/**
 * Un reel par angle publicitaire, 1080 × 1920, 18 s à 30 i/s.
 * Les textes reprennent exactement les angles des annonces images, pour que
 * les deux formats racontent la même chose.
 */
const DUREE = 540; // 18 s

const ANGLES: Array<{ id: string } & ReelProps> = [
  {
    id: 'A1-part-de-zero',
    image: 'A1.png',
    accroche: 'Vous partez de zéro ?',
    ligne2: "C'est exactement à ça qu'on sert.",
    ligne3: 'ETF, horizon de placement, diversification — expliqués sans jargon.',
  },
  {
    id: 'A2-etf-explique',
    image: 'A2.png',
    accroche: "Un ETF, c'est quoi ?",
    ligne2: 'Un panier d’actions, acheté en une seule fois.',
    ligne3: 'Ni magique, ni réservé aux initiés. On vous explique avant que vous décidiez.',
  },
  {
    id: 'A3-personne-ne-sait',
    image: 'A3.png',
    accroche: 'Personne ne commence en sachant.',
    ligne2: 'On répond à vos questions. Sans jargon.',
    ligne3: 'Vous décidez ensuite — ou pas.',
  },
];

// Version 2 : même angle, traitement visuel et rythme repris de zéro.
const V2 = [
  {
    id: 'v2-A1-part-de-zero',
    image: 'A1.png',
    motsAccroche: ['Vous', 'partez', 'de', 'zéro', '?'],
    ligne2: "C'est à ça qu'on sert",
    ligne3: 'ETF, horizon de placement, diversification — expliqués sans jargon.',
  },
];

// Spot « robot » : la durée vient des fichiers de voix réellement mesurés,
// pas d'un chiffre rond choisi à l'avance.
const ROBOT = Math.round(DUREE_S * 30);

export const Root: React.FC = () => (
  <>
    <Composition
      id="spot-robot-9x16"
      component={SpotRobot}
      durationInFrames={ROBOT}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="spot-robot-4x5"
      component={SpotRobot}
      durationInFrames={ROBOT}
      fps={30}
      width={1080}
      height={1350}
    />
    {V2.map(({ id, ...props }) => (
      <Composition
        key={id}
        id={id}
        component={ReelV2}
        durationInFrames={540}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={props}
      />
    ))}
    {ANGLES.map(({ id, ...props }) => (
      <Composition
        key={id}
        id={id}
        component={Reel}
        durationInFrames={DUREE}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={props}
      />
    ))}
  </>
);
