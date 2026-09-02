import { Composition } from 'remotion';
import { Ad } from './Ad';
import { AdPro } from './AdPro';

const FORMATS = [
  { id: '1x1', width: 1080, height: 1080 },
  { id: '4x5', width: 1080, height: 1350 },
  { id: '9x16', width: 1080, height: 1920 },
];
const ANGLES = ['A', 'B', 'C'];

export const Root = () => (
  <>
    {ANGLES.flatMap((angle) =>
      FORMATS.map((f) => (
        <Composition
          key={`${angle}-${f.id}`}
          id={`${angle}-${f.id}`}
          component={Ad}
          durationInFrames={450}
          fps={30}
          width={f.width}
          height={f.height}
          defaultProps={{ angle }}
        />
      ))
    )}
    {ANGLES.flatMap((angle) =>
      FORMATS.map((f) => (
        <Composition
          key={`Pro${angle}-${f.id}`}
          id={`Pro${angle}-${f.id}`}
          component={AdPro}
          durationInFrames={240}
          fps={30}
          width={f.width}
          height={f.height}
          defaultProps={{ angle }}
        />
      ))
    )}
  </>
);
