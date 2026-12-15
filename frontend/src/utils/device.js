import { useEffect, useState } from 'react';

const MOBILE_UA_REGEX =
  /(Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|RenvoraMobileApp)/i;

export const isMobileDevice = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (MOBILE_UA_REGEX.test(navigator.userAgent || '')) {
    return true;
  }
  const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  return window.innerWidth < 768 && hasTouch;
};

export const useIsMobile = () => {
  const [mobile, setMobile] = useState(() => isMobileDevice());

  useEffect(() => {
    const update = () => setMobile(isMobileDevice());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return mobile;
};
