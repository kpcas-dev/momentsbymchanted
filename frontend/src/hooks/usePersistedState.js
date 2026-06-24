import { useEffect, useState } from "react";

export function usePersistedState(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const saved = sessionStorage.getItem(`moments:ui:${key}`);
      return saved ? JSON.parse(saved) : initialValue;
    } catch {
      return initialValue;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(`moments:ui:${key}`, JSON.stringify(value));
    } catch {
      /* state still works in memory */
    }
  }, [key, value]);
  return [value, setValue];
}
