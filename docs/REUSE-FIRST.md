# Reuse-first audit (2026-11-29)

- KleinFind MIT, commit 778c299c570ec317df986e3efa167e68dccc960b: reused price cap strategy (adapted to JS), license retained. Python curl_cffi/selectolax network stack not directly portable to Workers and not activated.
- MarketPlaceLens MIT, commit 0f5a31bffd3baf2d5073344d9aac7b7e2352913e: inspected app/filters.py, useful required/excluded terms and category rules; FastAPI/httpx/BeautifulSoup stack is not a drop-in Workers service.
- Ricardo Bot commit fea6b91180150f002f930a4f5fe31798038e8bde: no license surfaced, not reused; shell curl and long-running process not suitable for Workers. No bypass of access controls.
- deal-finder MIT, commit 6896c1baffc96232e46b5ac7f5863cc43ddbd194: inspected notification and filter design; ntfy option to evaluate separately.
- Snagr AGPL-3.0, commit e79f385e4f7cdf711b376c5b48d2d7a7fa17a767: architecture reference only, no copied code; requires browser, database and model runtime. No additional server or paid API approved.

An actual connected marketplace search was exercised separately in ChatGPT. Its results included short Kleinanzeigen URLs with numeric listing IDs, free-price strings, titles and location coordinates; location/radius and product filtering were not reliable in that multi-product request. The connector is not a standalone Worker credential. The app now accepts short listing URLs and optional owner-provided structured JSON evidence. Seller claims remain unverified, unknown prices are not zero, and no live availability is inferred. No real listing data or owner location stored in this public repository. Automatic source access remains blocked on an authorized machine-accessible feed.
