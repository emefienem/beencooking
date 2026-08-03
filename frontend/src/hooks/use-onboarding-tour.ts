import { useEffect, useState } from "react";

const storageKey = (merchantId: string) =>
  `ebinum_tour_completed_${merchantId}`;

export function useOnboardingTour(merchantId?: string) {
  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    if (!merchantId) return;
    if (!localStorage.getItem(storageKey(merchantId))) setShowTour(true);
  }, [merchantId]);

  const completeTour = () => {
    if (merchantId) localStorage.setItem(storageKey(merchantId), "true");
    setShowTour(false);
  };

  return { showTour, completeTour };
}
