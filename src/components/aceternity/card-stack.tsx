import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface CardStackItem {
  id: string | number;
  title: string;
  subtitle?: string;
  content: React.ReactNode;
}

export interface CardStackProps {
  items: CardStackItem[];
  offset?: number;
  scaleFactor?: number;
  intervalMs?: number;
  className?: string;
}

/**
 * Aceternity UI — CardStack
 * Auto-cycling stacked highlight deck with smooth spring depth transitions.
 */
export const CardStack: React.FC<CardStackProps> = ({
  items,
  offset = 10,
  scaleFactor = 0.05,
  intervalMs = 4500,
  className,
}) => {
  const [cards, setCards] = useState<CardStackItem[]>(items);

  useEffect(() => {
    setCards(items);
  }, [items]);

  useEffect(() => {
    if (cards.length <= 1) return;
    const timer = window.setInterval(() => {
      setCards((prev) => {
        const next = [...prev];
        const last = next.pop();
        if (last) next.unshift(last);
        return next;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [cards.length, intervalMs]);

  return (
    <div className={cn('relative h-44 w-full max-w-sm', className)}>
      {cards.map((card, index) => (
        <motion.div
          key={card.id}
          className="absolute inset-x-0 flex h-44 flex-col justify-between rounded-2xl border border-white/15 bg-zinc-900/90 backdrop-blur-xl p-4 shadow-2xl"
          style={{ transformOrigin: 'top center' }}
          animate={{
            top: index * -offset,
            scale: Math.max(0.75, 1 - index * scaleFactor),
            zIndex: cards.length - index,
            opacity: index < 3 ? 1 - index * 0.16 : 0,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          <div className="text-sm text-white/85 leading-relaxed">{card.content}</div>
          <div>
            <p className="text-sm font-semibold text-white">{card.title}</p>
            {card.subtitle && <p className="text-xs text-white/55">{card.subtitle}</p>}
          </div>
        </motion.div>
      ))}
    </div>
  );
};
