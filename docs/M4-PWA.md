# M4 mobile PWA candidate

Polish mobile-first dashboard, installable manifest, offline static shell, private API access, explicit demo vs unverified candidate separation, owner alert import, source filtering, test scan and scheduler controls. No framework dependencies or paid services. Token is held in memory; no localStorage/sessionStorage. Logout and offline events clear private UI. Service worker caches only the static allowlist, never API responses. URLs use host checks and textContent, not innerHTML.

Platform smoke verifies asset serving and API authorization. Actual browser E2E, iPhone install and physical-device acceptance, PNG touch icons, push subscriptions and live feeds are still pending. This is not a deployed product. Offline mode cannot search or show private data. Do not expose real alert data to public hosting or commit it. Token is a development auth scheme; production review and rate limits remain required.
