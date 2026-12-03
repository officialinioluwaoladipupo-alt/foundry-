import type { ReactNode } from 'react';
import { motion } from 'motion/react';

export const EASE_ARCHITECTURAL = [0.16, 1, 0.3, 1] as const;

interface DraftRevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function DraftReveal({
  children,
  delay = 0,
  y = 18,
  className = '',
}: DraftRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.5, delay, ease: EASE_ARCHITECTURAL }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface HeroEntranceProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function HeroEntrance({
  children,
  delay = 0,
  y = 14,
  className = '',
}: HeroEntranceProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, delay, ease: EASE_ARCHITECTURAL }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface DraftStaggerProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
}

export function DraftStagger({
  children,
  className = '',
  staggerDelay = 0.07,
}: DraftStaggerProps) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface DraftStaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function DraftStaggerItem({ children, className = '' }: DraftStaggerItemProps) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.46, ease: EASE_ARCHITECTURAL },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface PageTransitionProps {
  routeKey: string;
  children: ReactNode;
}

export function PageTransition({ routeKey, children }: PageTransitionProps) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: EASE_ARCHITECTURAL }}
    >
      {children}
    </motion.div>
  );
}
