import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

/** The current time, refreshed every minute: the times left in the list keep moving (PFA-337). */
const useNow = (): Date => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);

  return now;
};

export default useNow;
