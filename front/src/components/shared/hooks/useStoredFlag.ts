import { useState } from "react";

const ON = "1";
const OFF = "0";

const read = (key: string, fallback: boolean): boolean => {
  if (typeof window === "undefined") return fallback;
  const stored = window.localStorage.getItem(key);
  return stored === null ? fallback : stored === ON;
};

/** A yes/no the browser remembers across visits (localStorage), e.g. a group folded away. */
const useStoredFlag = (key: string, fallback = false) => {
  const [value, setValue] = useState(() => read(key, fallback));

  const toggle = () => {
    const next = !value;
    setValue(next);
    window.localStorage.setItem(key, next ? ON : OFF);
  };

  return [value, toggle] as const;
};

export default useStoredFlag;
