import React, { createContext, useContext, useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AccordionContextValue {
  openItems: string[];
  toggle: (value: string) => void;
  type: 'single' | 'multiple';
}

const AccordionContext = createContext<AccordionContextValue | null>(null);

export interface AccordionProps {
  type?: 'single' | 'multiple';
  defaultValue?: string | string[];
  className?: string;
  children: React.ReactNode;
}

/** Animate UI Accordion — spring-animated height reveal with rotating chevron. */
export const Accordion: React.FC<AccordionProps> = ({
  type = 'single',
  defaultValue,
  className,
  children,
}) => {
  const [openItems, setOpenItems] = useState<string[]>(() => {
    if (!defaultValue) return [];
    return Array.isArray(defaultValue) ? defaultValue : [defaultValue];
  });

  const toggle = (value: string) => {
    setOpenItems((prev) => {
      if (type === 'multiple') {
        return prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value];
      }
      return prev.includes(value) && type === 'single' ? [] : [value];
    });
  };

  return (
    <AccordionContext.Provider value={{ openItems, toggle, type }}>
      <div className={cn('divide-y divide-[var(--border)]', className)}>{children}</div>
    </AccordionContext.Provider>
  );
};

const AccordionItemContext = createContext<{ value: string; open: boolean } | null>(null);

export const AccordionItem: React.FC<{
  value: string;
  className?: string;
  children: React.ReactNode;
}> = ({ value, className, children }) => {
  const ctx = useContext(AccordionContext);
  if (!ctx) throw new Error('AccordionItem must be used inside <Accordion>');
  const open = ctx.openItems.includes(value);
  return (
    <AccordionItemContext.Provider value={{ value, open }}>
      <div className={cn('overflow-hidden', className)}>{children}</div>
    </AccordionItemContext.Provider>
  );
};

export const AccordionTrigger: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className, children }) => {
  const ctx = useContext(AccordionContext);
  const item = useContext(AccordionItemContext);
  const id = useId();
  if (!ctx || !item) throw new Error('AccordionTrigger must be used inside <AccordionItem>');
  return (
    <button
      type="button"
      aria-expanded={item.open}
      aria-controls={`${id}-panel`}
      onClick={() => ctx.toggle(item.value)}
      className={cn(
        'group flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/40 rounded-lg',
        className
      )}
    >
      <span className="min-w-0">{children}</span>
      <motion.span
        animate={{ rotate: item.open ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 26, mass: 0.5 }}
        className="shrink-0 text-[var(--muted-foreground)] group-hover:text-[var(--foreground)]"
      >
        <ChevronDown className="h-4 w-4" />
      </motion.span>
    </button>
  );
};

export const AccordionContent: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className, children }) => {
  const item = useContext(AccordionItemContext);
  if (!item) throw new Error('AccordionContent must be used inside <AccordionItem>');
  return (
    <AnimatePresence initial={false}>
      {item.open && (
        <motion.div
          key="content"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{
            height: { type: 'spring', stiffness: 340, damping: 32, mass: 0.7 },
            opacity: { duration: 0.18, ease: 'easeOut' },
          }}
          className="overflow-hidden will-change-transform"
        >
          <div className={cn('px-4 pb-3.5 pt-0.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]', className)}>
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
