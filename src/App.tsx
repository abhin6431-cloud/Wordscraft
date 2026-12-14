import { useCallback, useEffect, useState } from 'react';
import { CraftGameShell } from './components/CraftGameShell';
import { isPrivacyRoute, PrivacyPolicyPage } from './components/PrivacyPolicy';

export default function App() {
  const [showPrivacyPage, setShowPrivacyPage] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isPrivacyRoute(window.location.pathname) : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncRoute = () => {
      setShowPrivacyPage(isPrivacyRoute(window.location.pathname));
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const handleBackToGame = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setShowPrivacyPage(false);
  }, []);

  if (showPrivacyPage) {
    return <PrivacyPolicyPage onBackToGame={handleBackToGame} />;
  }

  return <CraftGameShell />;
}
