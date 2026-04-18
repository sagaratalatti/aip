'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from './ui/button';

export function WizardSteps({
  step, total, onNext, onBack, canProceed, children,
}: {
  step: number; total: number; onNext: () => void; onBack: () => void;
  canProceed: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex gap-1 mb-6">
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} className={`h-1 flex-1 rounded ${i <= step ? 'bg-primary' : 'bg-muted'}`} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >{children}</motion.div>
      </AnimatePresence>
      <div className="flex justify-between mt-6">
        <Button variant="outline" onClick={onBack} disabled={step === 0}>Back</Button>
        <Button onClick={onNext} disabled={!canProceed}>{step === total - 1 ? 'Submit' : 'Next'}</Button>
      </div>
    </div>
  );
}
