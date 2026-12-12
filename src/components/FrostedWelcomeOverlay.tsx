import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  continueAsGuest,
  markOnboardingComplete,
  type FrostedAccountSession,
} from '../services/frostedAuthService';

interface FrostedWelcomeOverlayProps {
  visible: boolean;
  onComplete: (session?: FrostedAccountSession) => void;
}

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

/**
 * Welcome screen only — no login/account forms (login screen deleted).
 * Entering creates a guest session so chat/favorites work immediately.
 */
export const FrostedWelcomeOverlay: React.FC<FrostedWelcomeOverlayProps> = ({
  visible,
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);

  if (!visible) return null;

  const finish = (session?: FrostedAccountSession) => {
    setExiting(true);
    window.setTimeout(() => {
      onComplete(session);
    }, 420);
  };

  const handleEnter = () => {
    finish(continueAsGuest());
  };

  const handleSkip = () => {
    markOnboardingComplete();
    finish(undefined);
  };

  return (
    <div
      className={`fixed inset-0 z-[9990] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-[#03050a] text-white select-none transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle organic atmospheric lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(8, 145, 178, 0.16) 0%, rgba(148, 210, 226, 0.04) 30%, rgba(0, 0, 0, 0) 68%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        <motion.div
          key="welcome-step"
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center text-center px-4 py-6"
        >
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-[0_16px_48px_-12px_rgba(8,145,178,0.45)] mb-7">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              className="w-10 h-10 sm:w-12 sm:h-12"
              fill="none"
              stroke="#ffffff"
              strokeWidth="5.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {BRANCH_ANGLES.map((angle) => (
                <g key={angle} transform={`rotate(${angle} 32 32)`}>
                  <line x1="32" y1="32" x2="32" y2="5" />
                  <line x1="32" y1="13" x2="25" y2="6" />
                  <line x1="32" y1="13" x2="39" y2="6" />
                  <line x1="32" y1="21" x2="26.5" y2="15.5" />
                  <line x1="32" y1="21" x2="37.5" y2="15.5" />
                </g>
              ))}
            </svg>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3">
            Welcome to Frosted
          </h1>
          <p className="text-sm sm:text-base text-slate-300/85 max-w-sm leading-relaxed mb-9">
            Games, movies, TV, music and chat — everything in one cozy place. Jump right in.
          </p>

          <button
            type="button"
            onClick={handleEnter}
            className="group inline-flex items-center justify-center gap-2.5 w-full max-w-[260px] px-6 py-3.5 rounded-2xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-sm sm:text-base font-semibold shadow-[0_12px_32px_-8px_rgba(8,145,178,0.65)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
          >
            <span>Enter Frosted</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            onClick={handleSkip}
            className="mt-6 text-xs sm:text-sm text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Skip for now
          </button>
        </motion.div>
      </div>
    </div>
  );
};
