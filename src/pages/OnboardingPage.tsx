import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FullScreenMessage, primaryButton } from '../components/FullScreenMessage';
import { skipOnboarding } from '../components/RouteGuards';

/** Placeholder: Stage 1 replaces this with the real wizard. */
export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <FullScreenMessage title="Welcome to LiftIQ">
      <p className="text-sm text-[#a78b7d]">Profile setup hasn't been built yet. You can continue without it.</p>
      <button
        className={primaryButton}
        onClick={() => {
          skipOnboarding();
          navigate('/today', { replace: true });
        }}
      >
        Continue
      </button>
    </FullScreenMessage>
  );
};
