import { useCallback, useEffect, useState } from 'react';
import { CraftGameShell } from './components/CraftGameShell';
import { PrivacyPolicyView } from './components/PrivacyPolicyView';
import { adMobService, type AdConsentMode } from './game/adMobService';
import { isPrivacyPolicyPath } from './game/privacyPolicy';

export default function App() {
  const [showingPrivacyPage, setShowingPrivacyPage] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isPrivacyPolicyPath(window.location.pathname) : false
  );
  const [adConsent, setAdConsent] = useState<AdConsentMode>(() => adMobService.getConsent());

  useEffect(() => {
    const onPopState = () => {
      setShowingPrivacyPage(isPrivacyPolicyPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleChangeAdConsent = useCallback((mode: AdConsentMode) => {
    adMobService.setConsent(mode);
    setAdConsent(mode);
  }, []);

  const handleReturnToGame = useCallback(() => {
    if (typeof window !== 'undefined' && isPrivacyPolicyPath(window.location.pathname)) {
      window.history.pushState({}, '', '/');
    }
    setShowingPrivacyPage(false);
  }, []);

  if (showingPrivacyPage) {
    return (
      <PrivacyPolicyView
        mode="page"
        adConsent={adConsent}
        onChangeAdConsent={handleChangeAdConsent}
        onClose={handleReturnToGame}
      />
    );
  }

  return <CraftGameShell />;
}
