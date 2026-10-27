import React from 'react';
import { Composition } from 'remotion';
import { Reel, ReelProps } from './Reel';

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

export const Root: React.FC = () => (
  <>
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
