import { useEffect, useState } from "react";
import { getAuthProviders } from "../../api/auth.api";

// Asks the server which sign-in methods are switched on, so the Google button
// only shows when Google sign-in is configured. Hidden until the answer comes.
let cached = null;

export function useAuthProviders() {
  const [providers, setProviders] = useState(cached || { google: false, email: true, domains: [] });

  useEffect(() => {
    if (cached) return;
    let active = true;
    getAuthProviders()
      .then((res) => {
        cached = { google: Boolean(res?.data?.google), email: res?.data?.email !== false, domains: res?.data?.domains ?? [] };
        if (active) setProviders(cached);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return providers;
}
