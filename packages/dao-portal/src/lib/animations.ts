// packages/dao-portal/src/lib/animations.ts
import type { Variants } from 'framer-motion';

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};
export const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};
export const pulse: Variants = {
  idle: { scale: 1 },
  active: { scale: [1, 1.05, 1], transition: { duration: 1.6, repeat: Infinity } },
};
export const countUp = (from: number, to: number) =>
  ({ initial: { innerText: from }, animate: { innerText: to, transition: { duration: 0.8 } } });
