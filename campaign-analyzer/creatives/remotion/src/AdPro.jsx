import {
  AbsoluteFill,
  OffthreadVideo,
  staticFile,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

// Texte animé par-dessus un fond vidéo Seedance (8 s, 240 frames @30fps)
const THEMES = {
  A: {
    badge: 'CRYPTO-MIND',
    accent: '#e8c268',
    accentText: '#081226',
    video: 'A-pro-video-fond.mp4',
    headline: [['Un capital dès'], ['250 € ?', true]],
    sub: 'L’analyse crypto assistée par IA.\nPour investisseurs préparés.',
    cta: 'En savoir plus',
  },
  B: {
    badge: 'CRYPTO-MIND',
    accent: '#35e0ff',
    accentText: '#04121c',
    video: 'B-pro-video-fond.mp4',
    headline: [['L’IA d’analyse,'], ['en toute transparence', true]],
    sub: 'Données réelles, démonstration à l’appui.',
    cta: 'Demander une démo',
  },
  C: {
    badge: 'CRYPTO-MIND',
    accent: '#4d9aff',
    accentText: '#ffffff',
    video: 'C-pro-video-fond.mp4',
    headline: [['Débutant ?'], ['Soyez bien accompagné', true]],
    sub: 'IA simple + accompagnement humain.\nCapital dès 250 €.',
    cta: 'Commencer',
  },
};

export const AdPro = ({ angle }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = THEMES[angle];
  const vh = height / 100;

  const badgeIn = spring({ frame: frame - 6, fps, config: { damping: 200 } });
  const subIn = spring({ frame: frame - 55, fps, config: { damping: 200 } });
  const ctaIn = spring({ frame: frame - 160, fps, config: { damping: 12, mass: 0.8 } });
  const ctaPulse = frame > 185 ? 1 + 0.02 * Math.sin((frame - 185) / 5) : 1;
  const riskIn = interpolate(frame, [20, 45], [0, 0.65], { extrapolateRight: 'clamp' });
  const scrimIn = interpolate(frame, [0, 30], [0.55, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ fontFamily: 'Segoe UI, sans-serif', background: '#05080f' }}>
      <OffthreadVideo
        src={staticFile(t.video)}
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%' }}
      />
      {/* scrim pour la lisibilité */}
      <AbsoluteFill
        style={{
          opacity: scrimIn,
          background:
            'linear-gradient(180deg, rgba(5,8,15,0.35) 0%, rgba(5,8,15,0.02) 32%, rgba(5,8,15,0.2) 58%, rgba(5,8,15,0.9) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 7% 9%',
          gap: 2 * vh,
        }}
      >
        <div
          style={{
            letterSpacing: '0.35em',
            fontWeight: 700,
            fontSize: 2.1 * vh,
            color: t.accent,
            opacity: badgeIn,
            transform: `translateY(${(1 - badgeIn) * 18}px)`,
            textShadow: '0 2px 12px rgba(0,0,0,.6)',
          }}
        >
          {t.badge}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {t.headline.map(([line, accented], i) => {
            const s = spring({ frame: frame - 22 - i * 10, fps, config: { damping: 200 } });
            return (
              <div
                key={i}
                style={{
                  fontSize: 6.4 * vh,
                  lineHeight: 1.08,
                  fontWeight: 800,
                  letterSpacing: '-0.015em',
                  color: accented ? t.accent : '#fff',
                  opacity: s,
                  transform: `translateY(${(1 - s) * 50}px)`,
                  textShadow: '0 3px 18px rgba(0,0,0,.55)',
                }}
              >
                {line}
              </div>
            );
          })}
        </div>
        <div
          style={{
            fontSize: 2.8 * vh,
            lineHeight: 1.4,
            color: '#fff',
            opacity: subIn * 0.95,
            transform: `translateY(${(1 - subIn) * 26}px)`,
            whiteSpace: 'pre-line',
            textShadow: '0 2px 10px rgba(0,0,0,.6)',
          }}
        >
          {t.sub}
        </div>
        <div
          style={{
            alignSelf: 'flex-start',
            marginTop: 0.5 * vh,
            padding: `${1.9 * vh}px ${4.2 * vh}px`,
            borderRadius: 100,
            fontSize: 2.8 * vh,
            fontWeight: 700,
            background: t.accent,
            color: t.accentText,
            opacity: Math.min(ctaIn, 1),
            transform: `scale(${ctaIn * ctaPulse})`,
            boxShadow: `0 0 ${3.5 * vh}px ${t.accent}66`,
          }}
        >
          {t.cta}
        </div>
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          bottom: '2.2%',
          left: 0,
          right: 0,
          textAlign: 'center',
          fontSize: 1.5 * vh,
          color: '#fff',
          opacity: riskIn,
          textShadow: '0 1px 6px rgba(0,0,0,.8)',
        }}
      >
        Investir comporte des risques de perte en capital.
      </div>
    </AbsoluteFill>
  );
};
