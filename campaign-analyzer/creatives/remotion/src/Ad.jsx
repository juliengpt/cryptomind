import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

// ---------- config par angle (aligné sur COPIES.md / créas HTML) ----------
const THEMES = {
  A: {
    badge: 'CRYPTO-MIND',
    accent: '#e8c268',
    accentText: '#081226',
    bg: 'radial-gradient(120% 90% at 80% 10%, #10264d 0%, #081226 45%, #05080f 100%)',
    color: '#ffffff',
    headline: [['Un capital dès'], ['250 € ?', true]],
    sub: 'Découvrez l’analyse crypto assistée par IA.\nUn outil sérieux, pour investisseurs préparés.',
    bullets: ['Analyse de marché en continu', 'Signaux clairs, sans jargon', 'Réservé aux investisseurs préparés'],
    cta: 'En savoir plus',
  },
  B: {
    badge: 'CRYPTO-MIND',
    accent: '#35e0ff',
    accentText: '#04121c',
    bg: 'radial-gradient(110% 100% at 20% 90%, #062b33 0%, #071527 50%, #04070d 100%)',
    color: '#ffffff',
    headline: [['L’IA d’analyse,'], ['en toute', true], ['transparence', true]],
    sub: 'Voyez exactement ce que l’outil fait —\ndonnées réelles, démonstration à l’appui.',
    bullets: ['Données en temps réel', 'Détection de tendances', 'Démonstration transparente'],
    cta: 'Demander une démo',
  },
  C: {
    badge: 'CRYPTO-MIND',
    accent: '#0a6cff',
    accentText: '#ffffff',
    bg: 'linear-gradient(160deg, #f4f8fd 0%, #e2edf9 55%, #cfe3f6 100%)',
    color: '#0b1d3a',
    headline: [['Débutant ?'], ['Soyez bien', true], ['accompagné', true]],
    sub: 'Une IA simple à prendre en main,\nun accompagnement humain. Capital dès 250 €.',
    bullets: ['Prise en main guidée', 'Accompagnement humain', 'Capital de départ dès 250 €'],
    cta: 'Commencer',
  },
};

const CHART_POINTS = [760, 700, 730, 640, 665, 560, 595, 480, 515, 410, 445, 330];

export const Ad = ({ angle }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = THEMES[angle];
  const vh = height / 100;

  // ---------- timings (30 fps) ----------
  const badgeIn = spring({ frame: frame - 10, fps, config: { damping: 200 } });
  const chartProgress = interpolate(frame, [0, 260], [0, 1], {
    extrapolateRight: 'clamp',
  });
  const subIn = spring({ frame: frame - 100, fps, config: { damping: 200 } });
  const ctaIn = spring({ frame: frame - 330, fps, config: { damping: 12, mass: 0.8 } });
  const ctaPulse = frame > 360 ? 1 + 0.025 * Math.sin((frame - 360) / 6) : 1;
  const riskIn = interpolate(frame, [40, 70], [0, 0.55], { extrapolateRight: 'clamp' });

  // léger zoom d'ensemble pour garder de la vie
  const globalScale = interpolate(frame, [0, 450], [1, 1.04]);

  const chartD = CHART_POINTS.map(
    (y, i) => `${i === 0 ? 'M' : 'L'}${(i * 1000) / (CHART_POINTS.length - 1)},${y}`
  ).join(' ');

  return (
    <AbsoluteFill style={{ background: t.bg, fontFamily: 'Segoe UI, sans-serif', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${globalScale})` }}>
        {/* courbe de marché qui se dessine */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: angle === 'C' ? 0.35 : 0.5 }}
        >
          <defs>
            <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={t.accent} stopOpacity="0.25" />
              <stop offset="1" stopColor={t.accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`${chartD} L1000,1000 L0,1000 Z`}
            fill="url(#lg)"
            opacity={chartProgress}
          />
          <path
            d={chartD}
            fill="none"
            stroke={t.accent}
            strokeWidth="5"
            strokeOpacity="0.85"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={1 - chartProgress}
          />
          {/* point qui suit la courbe */}
          {chartProgress > 0.02 && chartProgress < 1 ? (
            <circle
              cx={chartProgress * 1000}
              cy={interpolatePoint(chartProgress)}
              r="11"
              fill={t.accent}
            />
          ) : null}
        </svg>

        {/* contenu */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '0 8%',
            gap: 3.2 * vh,
          }}
        >
          <div
            style={{
              letterSpacing: '0.35em',
              fontWeight: 700,
              fontSize: 2.4 * vh,
              color: t.accent,
              opacity: badgeIn,
              transform: `translateY(${(1 - badgeIn) * 20}px)`,
            }}
          >
            {t.badge}
          </div>

          {/* headline : lignes qui montent en cascade */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {t.headline.map(([line, accented], i) => {
              const s = spring({ frame: frame - 35 - i * 12, fps, config: { damping: 200 } });
              return (
                <div
                  key={i}
                  style={{
                    fontSize: 7.4 * vh,
                    lineHeight: 1.08,
                    fontWeight: 800,
                    letterSpacing: '-0.015em',
                    color: accented ? t.accent : t.color,
                    opacity: s,
                    transform: `translateY(${(1 - s) * 60}px)`,
                  }}
                >
                  {line}
                </div>
              );
            })}
          </div>

          <div
            style={{
              fontSize: 3 * vh,
              lineHeight: 1.4,
              color: t.color,
              opacity: subIn * 0.92,
              transform: `translateY(${(1 - subIn) * 30}px)`,
              whiteSpace: 'pre-line',
            }}
          >
            {t.sub}
          </div>

          {/* bullets séquencées */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1.6 * vh }}>
            {t.bullets.map((b, i) => {
              const s = spring({ frame: frame - 170 - i * 25, fps, config: { damping: 200 } });
              return (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.6 * vh,
                    fontSize: 2.6 * vh,
                    color: t.color,
                    opacity: s * 0.95,
                    transform: `translateX(${(1 - s) * 40}px)`,
                  }}
                >
                  <div
                    style={{
                      width: 2.2 * vh,
                      height: 2.2 * vh,
                      borderRadius: '50%',
                      background: t.accent,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: t.accentText,
                      fontSize: 1.5 * vh,
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    ✓
                  </div>
                  {b}
                </div>
              );
            })}
          </div>

          {/* CTA */}
          <div
            style={{
              alignSelf: 'flex-start',
              marginTop: 1 * vh,
              padding: `${2 * vh}px ${4.2 * vh}px`,
              borderRadius: 100,
              fontSize: 2.9 * vh,
              fontWeight: 700,
              background: t.accent,
              color: t.accentText,
              opacity: Math.min(ctaIn, 1),
              transform: `scale(${ctaIn * ctaPulse})`,
              boxShadow: `0 0 ${4 * vh}px ${t.accent}55`,
            }}
          >
            {t.cta}
          </div>
        </div>

        {/* mention risques */}
        <div
          style={{
            position: 'absolute',
            bottom: '2.5%',
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 1.6 * vh,
            color: t.color,
            opacity: riskIn,
          }}
        >
          Investir comporte des risques de perte en capital.
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// position Y approchée du point le long de la polyligne
function interpolatePoint(progress) {
  const seg = progress * (CHART_POINTS.length - 1);
  const i = Math.min(Math.floor(seg), CHART_POINTS.length - 2);
  const f = seg - i;
  return CHART_POINTS[i] + (CHART_POINTS[i + 1] - CHART_POINTS[i]) * f;
}
