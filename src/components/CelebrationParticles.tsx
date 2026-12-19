import React, { useMemo } from 'react';

interface Props {
  burstKey: number;
}

const COLORS = ['#38BDF8', '#2DD4BF', '#E0F2FE', '#67E8F9', '#A5F3FC', '#FDE68A'];

export const CelebrationParticles: React.FC<Props> = ({ burstKey }) => {
  const particles = useMemo(() => {
    if (!burstKey) return [];
    return Array.from({ length: 28 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
      const dist = 90 + Math.random() * 190;
      return {
        id: `${burstKey}-${i}`,
        tx: `${Math.cos(angle) * dist}px`,
        ty: `${Math.sin(angle) * dist - 40}px`,
        rot: `${Math.round((Math.random() - 0.5) * 320)}deg`,
        size: 6 + Math.round(Math.random() * 8),
        color: COLORS[i % COLORS.length],
        delay: `${Math.round(Math.random() * 90)}ms`,
        round: i % 2 === 0,
      };
    });
  }, [burstKey]);

  if (!burstKey || particles.length === 0) return null;

  return (
    <div
      key={burstKey}
      className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center overflow-hidden"
      aria-hidden="true"
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className="animate-particle absolute will-change-transform"
          style={
            {
              width: p.size,
              height: p.size,
              borderRadius: p.round ? '9999px' : '3px',
              backgroundColor: p.color,
              boxShadow: `0 0 14px ${p.color}`,
              animationDelay: p.delay,
              '--tx': p.tx,
              '--ty': p.ty,
              '--rot': p.rot,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
