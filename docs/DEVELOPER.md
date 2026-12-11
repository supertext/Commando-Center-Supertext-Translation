# Developer guide

Plugin Health collects version reports from the Supertext plugins and shows them to Supertext staff: which site runs which plugin version on which system and runtime version, whether its API key works, whether the site is reachable from the internet, and since when. This guide covers the report protocol (what every plugin implements), the app's architecture, local setup, tests, deployment and releasing.

The dashboard was called *Commando Center* until November 2026. Technical names kept the old name so nothing breaks: the `COMMANDO_*` settings, the cookies `commando_*`, the database `commando`, the image check's image `commando`, the Railway service and its address (which ships in every plugin as the report URL), and the user agent `Supertext-Commando-Center/…` of the ping. The plugins' library in `plugin-health/` is the *Plugin Health library*. The repository was renamed from `Commando-Center-Supertext-Translation` to `PluginHealth-Supertext-Translation` in December 2026; GitHub redirects the old address.

## Architecture

- **Next.js 16** (App Router, server components and server actions), TypeScript, Node.js 22, built as a standalone server (`output: 'standalone'`).
- **PostgreSQL** through [`postgres`](https://github.com/porsager/postgres) (no ORM). Plain SQL migrations in `migrations/`, applied by `scripts/migrate.mjs` before every start.
- **Sign-in with Supertext accounts** through Supertext's Person Service (OpenID Connect, see *Sign-in* below). There is no other way in (no shared password). Every page and every server action calls `requireAuth()`. Only `/` for signed-out visitors (the start page), `/api/v1/report`, `/health`, `/login`, `/auth/login`, `/auth/callback`, `/robots.txt`, `/sitemap.xml` and `/.well-known/security.txt` are public; `/api/v1/stats` needs its own token (see *Statistics API*).
- **Latest releases** come from the GitHub API (`Supertext/<plugin>` → newest non-draft release, pre-releases included, because 0.x versions are published as pre-releases). Cached for 24 hours in memory (a redeploy clears it); errors are cached for 10 minutes. `GITHUB_TOKEN` raises the rate limit.

| Path | What it is |
| --- | --- |
| `src/app/api/v1/report/route.ts` | The report endpoint |
| `src/app/api/v1/stats/route.ts`, `src/lib/stats.ts` | The statistics API (totals only, token in `COMMANDO_STATS_TOKEN`) |
| `src/app/page.tsx` | Installations list with filters and counts |
| `src/app/installations/[id]/page.tsx` | One installation: latest state, client mapping, notes, history |
| `src/app/clients/…` | Clients list and client page |
| `src/app/actions.ts` | Server actions (login, mapping, edits, deletes) |
| `src/app/layout.tsx`, `globals.css`, `src/components/main-nav.tsx` | Header, tabs and footer; the stylesheet (see *Look and feel*) |
| `public/` | `supertext-logo.svg`, `favicon.svg`, `fonts/` (Inter, SIL Open Font License); served as static files without login |
| `src/lib/report.ts` | Validates a report body |
| `src/lib/site-url.ts` | Normalizes the site URL, recognizes local and test hosts |
| `src/lib/db.ts` | All queries |
| `src/lib/db-url.mjs` | Database URL from `DATABASE_URL` + `COMMANDO_DB_NAME`, shared by the app and the migrations |
| `src/lib/auth.ts`, `session.ts` | Signed session cookie, `requireAuth()`, `currentUser()` |
| `src/lib/oidc.ts`, `oidc-cookies.ts`, `src/app/auth/{login,callback}/route.ts` | Sign-in with a Supertext account (OIDC): discovery, PKCE, ID token check, staff rule, sign-out at the Person Service |
| `scripts/oidc-stand-in.mjs` | A stand-in Person Service for local development, the screenshots and the image check |
| `src/app/api/v1/csp-report/route.ts`, `src/lib/csp-report.ts`, `src/app/csp/page.tsx` | CSP violation reports from our own pages (see *CSP reports*) |
| `src/proxy.ts`, `src/lib/csp.ts` | A fresh nonce and the Content-Security-Policy for every page (see *Code quality and security checks*) |
| `src/lib/callback.ts` | The callback ping: URL check, address blocklist, the request itself |
| `src/lib/pinger.ts` | When to ping (throttle, re-ping), stores the result |
| `src/lib/releases.ts`, `semver.ts` | Latest GitHub release per plugin and version comparison |
| `src/lib/proxy-usage.ts`, `src/app/proxy/page.tsx` | *Translation proxy* tab: which plugins use the translation proxy (see below) |
| `spec/` | Protocol schema and test vectors, shared with Plugin Health |
| `plugin-health/` | **Supertext Plugin Health**, the plugin side of the protocol in TypeScript, PHP, Python, .NET and Java (see below) |

### Data model

- `installations`: one row per **normalized site URL + plugin** with the latest reported state (including the newest API key check; with named keys `api_keys` holds each key with its newest check and the `api_key_*` columns their summary; `extensions` the last list of installed plugins and `extensions_at` when it came), the client it is mapped to, notes, first and last report.
- `reports`: every report received (event, versions, the key check if the report had one, the named keys as reported, the installed plugins if the report carried them, `changed` = differs from the previous state). The history on the installation page reads from here.
- `callback_pings`: every callback ping (time, trigger `report` or `manual`, URL, result, HTTP status, latency, detail); the installation keeps the latest result.
- `clients`: Supertext customers, created by hand. Names are unique regardless of case. Deleting a client unmaps its installations; deleting an installation deletes its history.

## Look and feel

The pages follow supertext.com, like the HubSpot app: the deep-green header bar (`#003230`, rounded bottom corners) with Supertext's mint logo (`public/supertext-logo.svg`, the website's own SVG) and *Plugin Health* next to it, the warm off-white background (`#f7f5f3`), deep-green text and outlines, mint (`#78ffaf`) for the main action, the active tab and good states (*latest*, *key ok*, *reachable*), light grey lines (`#dfe1df`), and pill-shaped buttons, tabs and filters. Text is set in Inter, bundled in `public/fonts/` (variable font, Latin and Latin Extended; SIL Open Font License in `Inter-LICENSE.txt`) and declared with `@font-face` in `src/app/globals.css`, so no font is loaded from elsewhere. Supertext's heading font (ABC Ginto Nord) is licensed and not bundled; headings use Inter Bold. The colours are CSS variables at the top of `globals.css`; there is one light theme. Focus rings are deep green on the page and mint in the header. The favicon is the logo's S mark on deep green. Every page ends with supertext.com's footer (`src/components/footer.tsx`: a dark green gradient with rounded top corners, the logo, supertext.com's Contact, Legal and Company columns in its English wording, the dashboard's version with links to its release and GitHub, and Supertext's YouTube, Meetup and LinkedIn); supertext.com's product, service and integration columns, the language switcher and *Proudly built and hosted in Switzerland* are left out (Plugin Health runs on Railway). When supertext.com changes those texts, update them in `Supertext-Integrations-Marketing` (`web/src/lib/supertextMenu.js`) and here. Signed out, `/` (`src/app/page.tsx`) renders the public start page (`src/components/landing.tsx`) instead of the installations: a hero with a sample report, the features, what the plugins send and never send (keep that table and the sample in step with *Report protocol*), the open-source links and a call to action for Supertext Integrations. It shows no data from the database. Signed out, the header has a menu like supertext.com's (*Features*, *What we track*, *Integrations*, *Login*); `/login` holds only the *Staff sign-in* card and the sign-in errors. External links open in a new tab (`rel="noopener"`). The start page is the only page search engines may index: `generateMetadata` in `src/app/page.tsx` sets `index, follow` and the canonical `<public URL>/` for signed-out visitors, the layout keeps `noindex` for every other page, `src/app/robots.ts` allows only `/$` and `src/app/sitemap.ts` lists `/`. Absolute URLs come from `COMMANDO_PUBLIC_URL` (default `https://pluginhealth.supertext.com`, `src/lib/public-url.ts`). The Docker image copies `public/` next to the standalone server.

## Report protocol

Every Supertext plugin implements this. The JSON schema is `spec/report-v1.schema.json`; `spec/report-examples.json` and `spec/site-url-vectors.json` are the shared test vectors. Plugins don't implement it themselves: they bundle [Supertext Plugin Health](../plugin-health/README.md), which builds and sends the reports, keeps the state and answers the ping.

### Request

```http
POST https://<center>/api/v1/report
Content-Type: application/json

{
  "schema": 1,
  "event": "upgraded",
  "site_url": "https://www.example.ch/",
  "plugin": { "name": "supertext-wordpress-polylang", "version": "2.1.0" },
  "system": { "name": "WordPress", "version": "6.9.0" },
  "runtime": { "name": "PHP", "version": "8.3.12" },
  "sdk_version": "0.3.0",
  "api_key_configured": true,
  "api_key_check": { "status": "ok", "checked_at": "2026-10-13T09:15:00+02:00", "http_status": 200 },
  "callback": { "url": "https://www.example.ch/wp-json/supertext/v1/ping" }
}
```

| Field | Required | Content |
| --- | --- | --- |
| `schema` | yes | `1` |
| `event` | yes | `installed` (first report of an installation), `settings_saved`, `upgraded` (plugin, system or runtime version changed since the last report), `api_key_check` (the key check result changed outside a settings save, see *The API key check*), `check` (sent by a command or test), `extensions` (an administrator sent the list of installed plugins, see *Installed plugins*), `languages` (an administrator sent the language mapping, see *Language mapping*). Lower case and `_`, at most 40 characters; other values are stored as given. |
| `site_url` | yes | The base URL of the installation, as the system knows it (WordPress `home_url()`, TYPO3 site base, Magento base URL of the default store, the shop domain for Shopify, …). Absolute `http`/`https`. |
| `plugin.name` | yes | The plugin's GitHub repository name (`Typo3-Supertext-Translation`). The dashboard reads the latest release from `github.com/Supertext/<name>`. |
| `plugin.version` | yes | From the plugin's official version source (see the conventions → *Releases*), never a second hardcoded copy. |
| `system.name`, `system.version` | name yes | The CMS, PIM, shop or application: `WordPress`, `TYPO3`, `Magento`, `Shopify`, … Use the system's own spelling. |
| `runtime.name`, `runtime.version` | no | `PHP`, `Node.js`, `Python`, `.NET`, `Java` and the full version. |
| `sdk_version` | no | Version of the bundled Supertext SDK (its `SDK_VERSION` constant). |
| `api_key_configured` | no | `true`/`false`. Never the key itself. |
| `callback.url` | no | The plugin's public ping endpoint (see *The callback ping*). Absolute http(s) URL on the site's host or a subdomain of it, at most 500 characters. A report without it keeps the stored one. |
| `api_key_check.status` | no | Result of the latest automatic key check: `ok`, `invalid` (Supertext answered 401/403), `missing` (no key set), `unreachable` (network error, timeout, HTTP 5xx), `error` (any other answer). Other values are stored as given. |
| `api_key_check.checked_at` | no | When the check ran, ISO 8601 with time zone. Missing, more than 5 minutes in the future or before 2020: the dashboard uses the time it received the report. |
| `api_key_check.http_status` | no | The HTTP status Supertext answered the check with |
| `api_key_check.error_code` | no | Supertext's error code from the response body, if any (at most 100 characters) |
| `api_keys` | no | For plugins with several API keys (WordPress: AI translation, professional orders, …): a list of 0 to 20 entries `{"name": "AI translation", "configured": true, "check": {…as api_key_check…}}`. `name` (1–60 characters, unique in the report) is what the plugin's settings call the key, never the key itself; `check` may be missing or `null` (not checked yet). When present, the dashboard stores every key and ignores `api_key_configured` and `api_key_check`; it keeps their summary (any key configured, the worst check: `invalid` before `error`, `unreachable`, `missing`, other values, `ok`), so lists and filters work the same. Plugins with one key may keep the two single-key fields. |
| `extensions` | no | The other plugins, extensions, modules or themes installed on the site, at most 500: `{"name": "Polylang Pro", "version": "3.7.2", "active": true, "type": "plugin"}`. Only `name` (1–100 characters) is required; `type` is the system's own word in lower case (`plugin`, `theme`, `module`, `extension`, `bundle`, `package`, `app`, …). Missing: the report has no list and the dashboard keeps the last one. See *Installed plugins*. |
| `languages` | no | The plugin's language mapping, at most 100 entries: `{"code": "de_CH", "supertext": "de-CH"}`, one per language configured in the system. `code` is the system's own code as it shows it (1–35 characters: letters, digits, `_ . @ -`); `supertext` the Supertext code it is translated as, or `null` when it isn't mapped. Missing: the report has no list and the dashboard keeps the last one. See *Language mapping*. |

Unknown fields are accepted and ignored, so later versions can add fields without breaking older centers. The body may be at most 64 KB (room for a few hundred installed plugins); strings must not contain control characters. A malformed `api_key_check` is dropped and the rest of the report is stored, so a plugin bug there never loses the version information; the same goes for malformed `api_keys` entries, duplicate names and entries past 20, and for malformed `extensions` entries, duplicates (same type and name, ignoring case) and entries past 500 (a malformed `version`, `active` or `type` is stored as `null`), and for malformed `languages` entries, duplicate codes (ignoring case) and entries past 100 (a malformed `supertext` code is stored as `null`).

Example with several keys (instead of `api_key_configured` and `api_key_check`):

```json
"api_keys": [
  { "name": "AI translation", "configured": true, "check": { "status": "ok", "checked_at": "2026-10-13T09:15:00+02:00", "http_status": 200 } },
  { "name": "Professional orders", "configured": true, "check": { "status": "invalid", "checked_at": "2026-10-13T09:15:01+02:00", "http_status": 401 } },
  { "name": "Review", "configured": false, "check": { "status": "missing" } }
]
```

The installation keeps the **newest** key check: a report without one (an `upgraded` report, an older plugin version) or with an older `checked_at` leaves the stored result alone. A changed key status counts as a change in the history (*API key rejected → ok*).

### Response

| Status | Meaning | Plugin does |
| --- | --- | --- |
| 202 | Stored | Remember what was reported (see below) |
| 400 | Invalid report (`error` says why) | Log once at debug level; it's a plugin bug |
| 413, 415 | Too large / not JSON | Same as 400 |
| 429 | Too many reports from this IP (60 per minute) | Try again later |
| 503 | Center can't store right now | Try again later |

The body is `{"ok": true}` or `{"ok": false, "error": "…"}`. Plugins ignore any other fields: later versions may return, for example, remote checks to run.

The site URL identifies the installation. The dashboard lower-cases scheme and host, converts international domains to punycode, drops default ports, user info, query, fragment and trailing slashes, and keeps a sub-path (`https://example.com/de/shop`). Local and test hosts (`localhost`, private IPs, `*.test`, `*.local`, `*.localhost`, `*.ddev.site`, single-label names, …) are flagged (`installations.local`). Staff can override that per installation (`installations.test_override`: `true` test, `false` real, `NULL` automatic, migration 007); a test installation is `COALESCE(test_override, local)` (`isTestInstallation()`), hidden by default in the list and left out of the statistics API. The ping still goes by `local` only. Same URL with two different plugins = two installations.

### When a plugin reports

1. **Settings saved.** After the administrator saves the plugin's settings and the automatic API key check has run, send `settings_saved` with its result in `api_key_check` — or `installed` if the plugin has never reported successfully.
2. **Upgrades.** The plugin stores the version set it last reported successfully: `"<plugin version>|<system version>|<runtime version>"`. On back-end requests that already run the plugin's code (its settings or status page, the translate action, a translation job, a CLI command), it compares the current set with the stored one. If they differ, it sends `upgraded`. This catches updates of the plugin, the system (e.g. WordPress 6.8 → 6.9) and the runtime (PHP 8.3 → 8.4) without relying on each system's update hooks. Don't check on front-end page views.
3. **Never block.** The report is fire-and-forget: at most 3 seconds timeout, no retries in the same request, errors only logged at debug level. A failed report never fails the save or the translation. Where the system offers it, send after the response (WordPress shutdown hook, Laravel/Symfony `kernel.terminate`, a queued job, `setImmediate`/background task).
4. **Throttle failures.** On failure, don't update the stored set and don't try again for an hour (store the time of the last attempt), so an unreachable center can't slow the back end down.
5. **Off means off.** With the setting off, send nothing — not even an "off" report.
6. **Server side only.** Reports go from the plugin's server code (or the hosted app's backend for Shopify and Wix), never from the editor's browser.

### The API key check

Every plugin checks the API key automatically, so administrators learn about a wrong key when they enter it, not when the first translation fails, and Supertext sees it in the dashboard. The check is the Supertext SDK's cost-free `checkApiKey()` (`GET features` against the Supertext API; no translation, nothing billed); Plugin Health's reporter calls it through the key checker the plugin passes in. It runs whether or not version reporting is on; only the report depends on the setting.

**When**

1. **Settings saved:** every time the plugin's settings are saved, after storing them. The result is shown on the settings page (messages below) and sent with the `settings_saved` report. An invalid key never blocks saving.
2. **Key from the environment or a config file** (Directus, Strapi, Ghost, …, where no save happens): on back-end requests, when the key differs from the one last checked. Compare a fingerprint (SHA-256 of the key, kept locally, never sent anywhere). Report `api_key_check`.
3. **A translation is rejected with 401 or 403:** set the status to `invalid` and report `api_key_check`, but only when the status changes (no report per failed translation).
4. **Test connection** (where the plugin has the button): run the same check and update the stored result; report `api_key_check` when the status changed.

**Several keys:** a plugin with more than one Supertext API key checks each one the same way and reports them by name in `api_keys` (Plugin Health ≥ 0.2: pass the keys by name). `api_key_check` is sent when any key's status changes; a rejected translation marks only the key it used.

**How**

- Timeout 10 seconds. Rate limit (429): the SDK's usual retries, then `error` with `http_status: 429`.
- Map the result: 2xx → `ok`; 401, 403 → `invalid`; no key set → `missing` (no request); network error, timeout, 5xx → `unreachable`; anything else → `error` with `http_status` and Supertext's `error_code` if the body has one.
- Store locally: status, time, HTTP status, error code, key fingerprint. The status/settings page shows the last result with its time.
- Never log or send the key; `error_code` and `http_status` only.

**Messages** (placeholders like `{status}` untranslated; in the UI, *supertext.com* and *supertext.com → Integrations → API* link to https://www.supertext.com/person/en/account/signin and https://www.supertext.com/en/integrations/api in a new tab):

| Result | en | de | fr | it |
| --- | --- | --- | --- | --- |
| `ok` | API key checked: the connection to Supertext works. | API-Schlüssel geprüft: Die Verbindung zu Supertext funktioniert. | Clé API vérifiée : la connexion à Supertext fonctionne. | Chiave API verificata: la connessione a Supertext funziona. |
| `invalid` | Supertext rejected the API key. Check that you copied the whole key, or generate a new one at supertext.com → Integrations → API (requires the Admin role). No Supertext account yet? Create one at supertext.com. | Supertext hat den API-Schlüssel abgelehnt. Prüfen Sie, ob Sie den ganzen Schlüssel kopiert haben, oder erstellen Sie einen neuen unter supertext.com → Integrations → API (erfordert die Rolle Admin). Noch kein Supertext-Konto? Erstellen Sie eines auf supertext.com. | Supertext a refusé la clé API. Vérifiez que vous avez copié la clé entière ou générez-en une nouvelle sur supertext.com → Integrations → API (rôle Admin requis). Pas encore de compte Supertext ? Créez-en un sur supertext.com. | Supertext ha rifiutato la chiave API. Verifichi di aver copiato l'intera chiave oppure ne generi una nuova su supertext.com → Integrations → API (richiede il ruolo Admin). Non ha ancora un account Supertext? Ne crei uno su supertext.com. |
| `missing` | No API key is set yet. No Supertext account yet? Create one at supertext.com. Generate your API key at supertext.com → Integrations → API (requires the Admin role). | Es ist noch kein API-Schlüssel eingetragen. Noch kein Supertext-Konto? Erstellen Sie eines auf supertext.com. Ihren API-Schlüssel erstellen Sie unter supertext.com → Integrations → API (erfordert die Rolle Admin). | Aucune clé API n'est encore saisie. Pas encore de compte Supertext ? Créez-en un sur supertext.com. Générez votre clé API sur supertext.com → Integrations → API (rôle Admin requis). | Non è ancora stata inserita alcuna chiave API. Non ha ancora un account Supertext? Ne crei uno su supertext.com. Generi la Sua chiave API su supertext.com → Integrations → API (richiede il ruolo Admin). |
| `unreachable` | The API key couldn't be checked because Supertext can't be reached. The settings are saved; check again later. | Der API-Schlüssel konnte nicht geprüft werden, weil Supertext nicht erreichbar ist. Die Einstellungen sind gespeichert; prüfen Sie ihn später erneut. | La clé API n'a pas pu être vérifiée, car Supertext n'est pas joignable. Les paramètres sont enregistrés ; réessayez plus tard. | Non è stato possibile verificare la chiave API perché Supertext non è raggiungibile. Le impostazioni sono salvate; riprovi più tardi. |
| `error` | The API key couldn't be checked: Supertext answered with an error ({status}). The settings are saved; check again later. | Der API-Schlüssel konnte nicht geprüft werden: Supertext hat mit einem Fehler geantwortet ({status}). Die Einstellungen sind gespeichert; prüfen Sie ihn später erneut. | La clé API n'a pas pu être vérifiée : Supertext a répondu par une erreur ({status}). Les paramètres sont enregistrés ; réessayez plus tard. | Non è stato possibile verificare la chiave API: Supertext ha risposto con un errore ({status}). Le impostazioni sono salvate; riprovi più tardi. |

Plugins that already have a *Test connection* button and an *authentication failed* message keep their wording if it carries both links; the table is for plugins that don't have one yet.

### Installed plugins

So Supertext support can spot conflicts (another multilingual plugin, a cache, a page builder), a plugin can send the list of the other plugins installed on the site: name, version, active or not, and the type where the system has several (WordPress plugins and themes, Magento modules, TYPO3 extensions, …).

- **By default only by hand:** the plugin's settings page has a button *Send installed plugins to Supertext*. It sends a report with event `extensions` and the list (Plugin Health ≥ 0.3: `sendExtensions(state, list)`). Nothing is sent automatically. With Plugin Health ≥ 0.4 the same button also sends the language mapping and is called *Send configuration to Supertext* (see *Language mapping*).
- **The developer may choose more:** a plugin can give Plugin Health a function that returns the list (`extensions` option); then every report carries it. Only where the list is cheap to read (no file scans on every back-end request: reports only run when one is due).
- **Off means off:** with *Send version information to Supertext* off the button sends nothing; the plugin says why.
- Include everything installed, active or not, the theme too. Never settings, licence keys, user data or paths. At most 500 entries (Plugin Health drops the rest).
- The dashboard keeps the latest list per installation (`installations.extensions`, `extensions_at`), shows it on the installation page, lists what changed in the history (*+ Yoast SEO 24.1*, *Polylang 3.6 → 3.7*, *Akismet deactivated*, *− WPML*) and finds sites by plugin name in the search.

Strings (use the system's own word instead of *plugins*: extensions in Joomla and TYPO3, modules in Magento and PrestaShop, packages, apps, …; `{count}` untranslated):

| | Button | Help text | Sent | Failed | Reporting off |
| --- | --- | --- | --- | --- | --- |
| en | Send installed plugins to Supertext | Sends Supertext the list of the plugins installed on this site (name, version, active or not), so Supertext support can help with conflicts. Nothing else is sent. | Sent: {count} plugins. | The list couldn't be sent. Try again later. | Turn on *Send version information to Supertext* to send the list. |
| de | Installierte Plugins an Supertext senden | Sendet Supertext die Liste der auf dieser Website installierten Plugins (Name, Version, aktiv oder nicht), damit der Supertext-Support bei Konflikten helfen kann. Sonst wird nichts übertragen. | Gesendet: {count} Plugins. | Die Liste konnte nicht gesendet werden. Versuchen Sie es später erneut. | Aktivieren Sie *Versionsinformationen an Supertext senden*, um die Liste zu senden. |
| fr | Envoyer les plugins installés à Supertext | Envoie à Supertext la liste des plugins installés sur ce site (nom, version, actif ou non), afin que le support Supertext puisse vous aider en cas de conflit. Rien d'autre n'est transmis. | Envoyé : {count} plugins. | La liste n'a pas pu être envoyée. Réessayez plus tard. | Activez *Envoyer les informations de version à Supertext* pour envoyer la liste. |
| it | Inviare i plugin installati a Supertext | Invia a Supertext l'elenco dei plugin installati su questo sito (nome, versione, attivo o no), affinché l'assistenza Supertext possa aiutarLa in caso di conflitti. Non viene trasmesso nient'altro. | Inviato: {count} plugin. | Non è stato possibile inviare l'elenco. Riprovi più tardi. | Attivi *Inviare le informazioni sulla versione a Supertext* per inviare l'elenco. |

### Language mapping

So Supertext can see which languages the plugins translate and spot sites with languages that can't be translated yet, a plugin can send its language mapping: every language configured in the system (CMS locales, store views, Fluent locales, …) with the Supertext code it maps to (see the conventions → *Languages*: the plugin's mapping, else an exact match, else the SDK default; `null` when none applies).

```json
"languages": [
  { "code": "de_CH", "supertext": "de-CH" },
  { "code": "fr_FR", "supertext": "fr-FR" },
  { "code": "en_IE", "supertext": null }
]
```

- **By default only by hand**, together with the installed plugins: one button *Send configuration to Supertext* (strings below) sends one report with event `extensions` carrying both lists. With Plugin Health ≥ 0.4, give the reporter for that call a `languages` function and call `sendExtensions(state, list)` (WordPress does). A plugin without the installed-plugins list sends the mapping alone with `sendLanguages(state, list)` (event `languages`). Don't add a second button.
- **The developer may choose more:** a `languages` function given to Plugin Health makes every report carry the mapping.
- **Off means off:** with *Send version information to Supertext* off the button sends nothing; the plugin says why.
- Send the code the system shows (`de_CH`, not a translated name) and the Supertext code the plugin would actually use, after its own resolution. Source and target languages alike; at most 100 (Plugin Health drops the rest).
- The dashboard keeps the latest mapping per installation (`installations.languages`, `languages_at`), shows it on the installation page with unmapped languages marked, lists what changed in the history (*+ it → it-CH*, *de_CH: de-DE → de-CH*, *− en_IE*), finds sites by either code in the search, and counts the Supertext languages in the statistics API.

Strings of the combined button (`{plugins}`, `{languages}` untranslated, use the system's own word for *plugins*; *Failed* and *Reporting off* as for the installed plugins). Don't call it anonymous: every report carries the site's address.

| | Button | Help text | Sent |
| --- | --- | --- | --- |
| en | Send configuration to Supertext | Sends Supertext the plugins installed on this site (name, version, active or not) and its Supertext language mappings, so Supertext support can help better. Nothing else is sent. | Sent: {plugins} plugins, {languages} languages. |
| de | Konfiguration an Supertext senden | Sendet Supertext die auf dieser Website installierten Plugins (Name, Version, aktiv oder nicht) und ihre Supertext-Sprachzuordnungen, damit der Supertext-Support besser helfen kann. Sonst wird nichts übertragen. | Gesendet: {plugins} Plugins, {languages} Sprachen. |
| fr | Envoyer la configuration à Supertext | Envoie à Supertext les plugins installés sur ce site (nom, version, actif ou non) et ses correspondances de langues Supertext, afin que le support Supertext puisse mieux vous aider. Rien d'autre n'est transmis. | Envoyé : {plugins} plugins, {languages} langues. |
| it | Inviare la configurazione a Supertext | Invia a Supertext i plugin installati su questo sito (nome, versione, attivo o no) e le sue corrispondenze linguistiche Supertext, affinché l'assistenza Supertext possa aiutarLa meglio. Non viene trasmesso nient'altro. | Inviato: {plugins} plugin, {languages} lingue. |

### The callback ping

So that Supertext can later call installations back (e.g. "translation ready"), the dashboard checks whether each installation is reachable from the internet: it calls the plugin's ping endpoint and checks the answer.

**The plugin's endpoint**

- A public route that needs no login, no session and no CSRF token, excluded from the CMS's page cache, answering only `GET`. Suggested paths: WordPress `/wp-json/supertext/v1/ping`, TYPO3 an eID or middleware path, Joomla `index.php?option=com_ajax&plugin=supertext&format=json`, Magento `/rest/V1/supertext/ping`, Node CMSs `/supertext/ping` under their API prefix. The plugin sends the full URL in `callback.url`, built from the site's own base URL.
- Request: `GET <url>?challenge=<c>` (or `&challenge=` when the URL already has a query). `c` matches `^[A-Za-z0-9_-]{16,64}$`; anything else gets HTTP 400 `{"ok":false}`, so nothing a caller sends is reflected.
- Answer: HTTP 200, `Content-Type: application/json`, `Cache-Control: no-store`, body `{"ok":true,"plugin":"<repo name>","challenge":"<c>"}`. Nothing else: no versions, no settings, no data. The answer is the same for everyone; there is nothing to protect.
- Only while version reporting is on. With reporting off: HTTP 404 and no `callback` in reports.
- Hosted apps (Shopify, Wix) and plugins without a server part (the design-file scripts) send no `callback`.
- `spec/callback-vectors.json` → `endpoint` has the cases Plugin Health's `pingResponse()` tests run.

**The dashboard's ping**

- When: after a report with `callback.url`, once the answer has been sent (Next.js `after()`), when the URL is new, the event is `installed`, `settings_saved` or `check`, or the last ping is more than 6 hours old. Never more than once a minute per installation, at most 8 pings at once. Staff can press **Ping now** on the installation page. Local and test hosts are never pinged.
- Safety (the URL comes from an unauthenticated report, so the dashboard must not become a tool for probing other hosts or its own network): the URL's host must be the site's host or a subdomain of it (a leading `www.` of the site is ignored); `http`/`https` only, no user info; port 80, 443 or the site's own port. Every address the host resolves to is checked when the socket connects (no DNS rebinding), IP literals before: loopback, private, link-local (including cloud metadata `169.254.169.254`), CGNAT (`100.64.0.0/10`), unique-local IPv6 (Railway's private network), multicast and reserved ranges are refused. `GET` only, no redirects followed, no cookies, 5 s timeout, at most 4 KB read, TLS certificates verified. User agent `Supertext-Commando-Center/<version> (+https://github.com/Supertext/PluginHealth-Supertext-Translation)`.
- Results: `reachable` (HTTP 200 and the challenge echoed by the right plugin; latency stored), `unreachable` (DNS, connection, timeout, TLS), `blocked` (any non-2xx, including redirects to a login page), `wrong_answer` (2xx but not the plugin's answer: a cache, maintenance or firewall page, another plugin), `refused` (the dashboard didn't connect: other host, port or a private address). Each result has a short plain `detail` ("HTTP 302 to /wp-login.php", "connection timed out").
- The dashboard's outgoing IP addresses aren't fixed (Railway). Customers who only let known addresses in can't allow it yet; see the roadmap.

**Test-only switches** (never set in production; the image check makes sure the image doesn't set them): `COMMANDO_PING_ALLOW_PRIVATE=1` allows private addresses, `COMMANDO_PING_HOSTS=host=ip[:port],…` connects to fixed addresses instead of DNS (the `Host` header and TLS name stay the real host). The integration tests and `npm run docs:screenshots` use them.

### The setting in the plugins

Every plugin has this setting, **on by default**, next to its other settings (environment variable `SUPERTEXT_VERSION_REPORTS=0` turns it off where settings live in the environment, e.g. Directus, Strapi, Ghost; the plugin's settings file elsewhere). The URL of the dashboard can be overridden for tests with `SUPERTEXT_REPORT_URL`; the default is in Plugin Health.

Strings (use the CMS's own word for the system instead of *CMS* where it has one: shop, PIM, …):

| | Label | Help text |
| --- | --- | --- |
| en | Send version information to Supertext | Sends the site URL and the versions of this plugin, the CMS and the runtime to Supertext when you save these settings and after an update, so Supertext support can see which version you run. No content, no API key and no personal data are sent. |
| de | Versionsinformationen an Supertext senden | Sendet die URL der Website sowie die Versionen dieses Plugins, des CMS und der Laufzeitumgebung an Supertext, wenn Sie diese Einstellungen speichern und nach einem Update. So sieht der Supertext-Support, welche Version Sie einsetzen. Es werden keine Inhalte, kein API-Schlüssel und keine Personendaten übertragen. |
| fr | Envoyer les informations de version à Supertext | Envoie à Supertext l'URL du site ainsi que les versions de ce plugin, du CMS et de l'environnement d'exécution lorsque vous enregistrez ces paramètres et après une mise à jour. Le support Supertext voit ainsi quelle version vous utilisez. Aucun contenu, aucune clé API et aucune donnée personnelle ne sont transmis. |
| it | Inviare le informazioni sulla versione a Supertext | Invia a Supertext l'URL del sito e le versioni di questo plugin, del CMS e dell'ambiente di esecuzione quando salva queste impostazioni e dopo un aggiornamento. In questo modo l'assistenza Supertext vede quale versione utilizza. Non vengono trasmessi contenuti, chiavi API né dati personali. |

Each plugin's `docs/INSTALLATION.md` lists the setting with exactly what is sent and how to turn it off.

## Translation proxy usage

The *Translation proxy* tab shows which plugins send their translations through the Supertext translation proxy ([Localization-Review-Supertext-Translation](https://github.com/Supertext/Localization-Review-Supertext-Translation)), per proxy tenant (one Supertext API key, labelled in the proxy): plugin and version (compared with the latest release like the installations), SDK, uploads, uploads the proxy answered from its memory, key checks, first and last request. The dashboard only shows usage: translations and review links stay in the proxy.

- Read server-side from the proxy's `GET /api/usage` (`Authorization: Bearer <COMMANDO_PROXY_TOKEN>`, the proxy's `REVIEW_USAGE_TOKEN`; schema in the proxy's developer guide → *Usage API*), 5 s timeout, no redirects, 2 MB cap, invalid entries dropped, cached for a minute in memory.
- `COMMANDO_PROXY_URL` is set by staff, like `GITHUB_API_URL`; it never comes from a report, so the callback ping's guard doesn't apply. Use the proxy's public URL.
- The proxy knows plugins by API key, not by site URL, so its rows aren't joined with the installations. Joining them would need the plugins to report their key fingerprint (a protocol change in Plugin Health).

## CSP reports

`POST /api/v1/csp-report` (public, like the report endpoint) takes the CSP violation reports browsers send for our own pages: the Reporting API (`application/reports+json`, from `Reporting-Endpoints` + `report-to`) and the older `report-uri` (`application/csp-report`). `src/lib/csp-report.ts` keeps only reports whose page is on one of our hosts (`CSP_REPORT_SITES`, or `COMMANDO_CSP_SITES`), and of each only the page's host and path, the directive and the blocked source's origin (or `inline`, `eval`, `data`, …): never query strings or fragments, which can carry tokens (Wix's `?instance=`, Shopify's `id_token`, review links' `#token`), and never the sender's IP address. Limits: 64 KB per request, 20 reports per request, 120 requests a minute per IP; at most 500 different violations per site (table `csp_violations`, migration 008; counts keep growing). Always `204` for a readable report. The *CSP reports* page (`src/app/csp/page.tsx`) shows the last 30 days and deletes rows not seen for 90 days.

Pages send their reports here with `report-uri https://pluginhealth.supertext.com/api/v1/csp-report; report-to csp` in their policy and `Reporting-Endpoints: csp="https://pluginhealth.supertext.com/api/v1/csp-report"`. A policy being tried out goes in `Content-Security-Policy-Report-Only` with the same reporting, so it shows what it would block before it is enforced.

## Statistics API

`GET /api/v1/stats` gives the totals the dashboard shows, per plugin, for reports, spreadsheets or other tools. Totals only: no site URLs, client names, notes or IP addresses, and of the other plugins installed on the sites only how many, never their names. Language mappings are counted per code.

- **Off** until `COMMANDO_STATS_TOKEN` is set in Railway (at least 32 characters, `openssl rand -base64 48`); then `404`.
- **One shared token**, sent as `Authorization: Bearer <token>` (never in the URL, where it would land in logs). Compared in constant time (SHA-256 of both sides). Missing or wrong: `401` with `WWW-Authenticate: Bearer`. To revoke or rotate it, change the variable (Railway redeploys); everyone using it needs the new one.
- **Limits:** 60 requests per minute per address, and 10 wrong tokens per minute per address (then `429`). Answers carry `Cache-Control: no-store`.
- **Parameters:** `?local=1` includes test installations (local and test hosts, and those staff marked as test), like the dashboard's *Show test installations*. Without it they're left out; installations staff marked as real are always counted.

```bash
curl -H "Authorization: Bearer $COMMANDO_STATS_TOKEN" https://pluginhealth.supertext.com/api/v1/stats
```

```json
{
  "ok": true,
  "generated_at": "2026-11-09T12:00:00.000Z",
  "active_days": 30,
  "include_local": false,
  "totals": { "installations": 42, "active": 37, "up_to_date": 30, "outdated": 9, "api_key_problem": 2, "unreachable": 3, "with_client": 25, "plugins": 12, "extensions": { "...": "as per plugin" }, "languages": { "...": "as per plugin" }, "growth": [{ "month": "2026-10", "new": 30, "total": 30 }, { "month": "2026-11", "new": 12, "total": 42 }] },
  "plugins": [
    {
      "plugin": "Strapi-Supertext-Translation",
      "latest_release": "0.5.0",
      "installations": 3, "active": 2, "up_to_date": 2, "outdated": 1, "api_key_problem": 1, "unreachable": 1, "with_client": 1,
      "versions": [{ "value": "0.5.0", "installations": 2 }, { "value": "0.4.0", "installations": 1 }],
      "system_versions": [{ "value": "Strapi 5.20.0", "installations": 2 }, { "value": "Strapi 5.21.0", "installations": 1 }],
      "runtimes": [{ "value": "Node.js 22.11.0", "installations": 3 }],
      "sdk_versions": [{ "value": "0.9.0", "installations": 3 }],
      "api_key_status": [{ "value": "ok", "installations": 2 }, { "value": "invalid", "installations": 1 }],
      "extensions": {
        "reported": 2,
        "installed": { "min": 12, "median": 18, "mean": 18, "max": 24 },
        "active": { "min": 9, "median": 13.5, "mean": 13.5, "max": 18 },
        "by_type": [{ "type": "plugin", "installations": 2, "installed": { "min": 10, "median": 15, "mean": 15, "max": 20 } }]
      },
      "languages": {
        "reported": 2,
        "with_unmapped": 1,
        "per_site": { "min": 2, "median": 2.5, "mean": 2.5, "max": 3 },
        "supertext": [{ "value": "de-CH", "installations": 2 }, { "value": "fr-FR", "installations": 1 }],
        "mappings": [{ "code": "de_CH", "supertext": "de-CH", "installations": 2 }, { "code": "en_IE", "supertext": null, "installations": 1 }]
      },
      "growth": [{ "month": "2026-10", "new": 2, "total": 2 }, { "month": "2026-11", "new": 1, "total": 3 }]
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `installations` | Installations (one per site and plugin) |
| `active` | Reported in the last `active_days` (30) days |
| `up_to_date` / `outdated` | Plugin version at or above / below the latest GitHub release. Dev builds from a branch (`dev-main`, `1.4.x-dev`, `1.4.0-dev`, as the demos run) count as up to date. Installations whose plugin has no release, or whose version can't be read, count in neither |
| `api_key_problem` | Latest automatic key check not `ok` |
| `unreachable` | Latest callback ping not `reachable` |
| `with_client` | Mapped to a client in the dashboard |
| `versions`, `system_versions`, `runtimes`, `sdk_versions`, `api_key_status` | Installations per value, most first; `null` = not reported (or the key not checked yet) |
| `extensions` | How many other plugins the sites have installed (see *Installed plugins*): `reported` = installations that sent their list; `installed` and `active` = min, median, mean (one decimal) and max per site, `null` while no list was sent (`active` only over lists that say which are active); `by_type` = per type (`plugin`, `theme`, `mu-plugin`, …, `null` = not given) the installations listing at least one and how many each lists. Counts only, never names |
| `languages` | The plugins' language mappings (see *Language mapping*): `reported` = installations that sent one; `with_unmapped` = of those, installations with at least one language without a Supertext code; `per_site` = languages per site (min, median, mean, max); `supertext` = installations using each Supertext code (a site counts once per code); `mappings` = installations per system code and the Supertext code it maps to (`null` = not mapped) |
| `growth` | New installations per calendar month (UTC) by their first report, from the first month to the current one, with the running `total`. Counts the installations as they are now: a deleted installation is gone from the past months too |

Plugins are sorted by installations. New fields may be added; clients should ignore what they don't know.

## Supertext Plugin Health

`plugin-health/` holds the library every plugin bundles for this protocol, in TypeScript (the reference), PHP, Python, .NET and Java: `InstallationReporter` (reports, state, failure backoff), `reportsEnabled()` and `pingResponse()`. It needs nothing from the Supertext SDK: the plugin passes the SDK's key check (`checkApiKey()` + `apiKeyFingerprint()`) and `SDK_VERSION` in. Usage, API and bundling: [plugin-health/README.md](../plugin-health/README.md).

- Behaviour is pinned by `plugin-health/spec/reporter.json` (the reporter's scenarios, the setting, the ping answers) plus this repo's `spec/`. A protocol change here updates the spec, all five languages, their tests and `plugin-health/CHANGELOG.md` in the same commit.
- `test/unit/plugin-health.test.ts` replays the reporter scenarios with the TypeScript reference and runs every report body through the dashboard's own parser, so the client and the server can't drift apart.
- The default report URL is written only in `plugin-health/config.json` (`https://pluginhealth.supertext.com/api/v1/report`); each language reads the copy that ships with its sources (`scripts/sync-config.sh` writes the copies). `SUPERTEXT_REPORT_URL` overrides it. Plugins bundled before 0.2.0 report to `https://commandocenter-production.up.railway.app/api/v1/report`, so the Railway address must keep working.
- CI: `.github/workflows/plugin-health.yml` (every language, plus checks that all five carry one version, `plugin-health/scripts/check-versions.sh`, and the same config, `plugin-health/scripts/sync-config.sh --check`). Releases: a new `## X.Y.Z — YYYY-MM-DD` section in `plugin-health/CHANGELOG.md` → `.github/workflows/plugin-health-release.yml` tags `plugin-health-vX.Y.Z` (0.x as pre-releases), independent of the dashboard's own releases.
- Plugins bundle a copy with `scripts/vendor-plugin-health.sh <tag or commit>`; never edit a copy.

## Sign-in

The Person Service (`Supertext.Person`, IdentityServer 4) is Supertext's OpenID Connect provider; production issuer `https://www.supertext.com/person`. The dashboard is a client like Supertext's other staff tools (Diffuso admin, SQL generator): authorization code flow with PKCE, no client secret (`COMMANDO_OIDC_CLIENT_SECRET` is supported if the client gets one). The registration snippet is in the installation guide.

1. `/auth/login` fetches the discovery document (cached an hour), creates `state`, `nonce` and a PKCE verifier, keeps them in the signed cookie `commando_oidc` (10 minutes, path `/auth`, HttpOnly, SameSite=Lax) and redirects to the authorize endpoint with scopes `openid profile email custom.profile`.
2. `/auth/callback` checks `state` and the cookie's age, exchanges the code at the token endpoint (with the verifier), and checks the ID token: signature against the issuer's JWKS (RS256/384/512, ES256/384; `none` and HMAC refused; keys re-fetched once when the `kid` is unknown), `iss`, `aud` (and `azp` with several audiences), `exp`/`iat` with 2 minutes' leeway, `nonce`, `sub`. Then it reads the userinfo endpoint and merges its claims if the `sub` matches (the role may come from either).
3. **Staff rule**: one of `COMMANDO_OIDC_ALLOWED_ROLES` (default `Administrator`, `Domain.Constants.Roles.Administrator` in the Person Service, the role its own admin pages require; it arrives in the `role` claim with the scope `custom.profile`), or an address or `@domain` from `COMMANDO_OIDC_ALLOWED_EMAILS` (not if `email_verified` is `false`). Others go back to `/login?error=denied`.
4. The session cookie `commando_session` is `v2.<payload>.<hmac>` with the Person Service `sub`, name and e-mail and the expiry (12 hours), signed with a key derived from `COMMANDO_SESSION_SECRET`. Sessions from the shared password the dashboard had until November 2026 are refused. The ID token is kept in `commando_idt` (HttpOnly, only if under 3.5 KB) solely as `id_token_hint` for signing out. No access or refresh token is kept.
5. *Sign out* deletes both cookies and redirects to the end-session endpoint with `post_logout_redirect_uri=<center>/login`.

Outgoing requests go only to the configured issuer: https (http only for `localhost`/`127.0.0.1`, for the stand-in), every endpoint from the discovery document must be on the issuer's origin, redirects are not followed, 10 s timeout, 256 KB per answer. The callback is rate-limited (30 per 15 minutes per IP). Logs say why a sign-in failed or was refused, never codes, tokens, names or addresses. The callback and sign-out addresses come from `COMMANDO_PUBLIC_URL`, else from `X-Forwarded-Host`/`-Proto` (the Person Service only accepts registered addresses anyway).

Locally, `node scripts/oidc-stand-in.mjs` serves a stand-in Person Service on `http://127.0.0.1:8767/person` whose login page offers two invented people: Ada Muster (Administrator, gets in) and Max Kunde (Customer, refused):

```bash
node scripts/oidc-stand-in.mjs &
COMMANDO_OIDC_ISSUER=http://127.0.0.1:8767/person COMMANDO_OIDC_CLIENT_ID=Supertext.PluginHealth.Admin.UI \
COMMANDO_SESSION_SECRET=local-session-secret-0123456789abcdef npm run dev
```

## Local setup

Needs Node.js 22 and a PostgreSQL server (any version from 14).

```bash
npm ci
cp .env.example .env.local      # then set DATABASE_URL and the sign-in (stand-in, see Sign-in)
npm run dev                     # applies migrations, then http://localhost:3000
```

Postgres in Docker: `docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16`, then `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres` and `COMMANDO_DB_NAME=commando` (the app creates the database).

Send a report by hand:

```bash
curl -i -H 'Content-Type: application/json' \
  -d '{"schema":1,"event":"check","site_url":"https://www.example.ch","plugin":{"name":"Typo3-Supertext-Translation","version":"0.4.0"},"system":{"name":"TYPO3","version":"13.4.2"}}' \
  http://localhost:3000/api/v1/report
```

## Tests

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests: URL normalization, report validation, the API key check and the callback URL check and address blocklist against `spec/`; real pings against local test servers (reachable, wrong answer, blocked, timeout, refused, DNS-rebinding style names); versions, sessions, the OIDC sign-in against a fake issuer (discovery, PKCE, every ID token check, userinfo, staff rule, sign-out URL), rate limit, database URL, release lookup |
| `npm run test:integration` | Migrations (twice), the store (including which key check an installation keeps), the report endpoint and the ping after a report (throttle, *Ping now*, blocked and refused endpoints) against a real Postgres and a local ping server. Needs `TEST_DATABASE_URL` (default `postgres://postgres:postgres@127.0.0.1:5432/postgres`); drops and recreates the database `commando_test` on it |
| `test/image-check.sh` | The Docker image: starts it twice against Postgres, checks health, the start page's Login link, the redirect of other pages to `/login`, the start of the Supertext sign-in against the stand-in Person Service, reports, migrations that the login page has no password field, and that the session secret never reaches the log |

CI (`.github/workflows/ci.yml`) runs all of them on every push and pull request, with Postgres 16 as a service.

## Docs screenshots

`npm run docs:screenshots` fills an empty center with invented sample sites and clients and saves the screenshots in `docs/images/`. It starts a stand-in on port 8766 for the GitHub releases API, the sample sites' ping endpoints, the translation proxy's usage API and the Person Service (it signs in as the invented Ada Muster), so start the dashboard against it first (with a fresh database and a fresh process: the ping throttle lives in memory):

```bash
GITHUB_API_URL=http://127.0.0.1:8766 COMMANDO_PROXY_URL=http://127.0.0.1:8766 COMMANDO_PROXY_TOKEN=docs-proxy-token \
COMMANDO_PING_ALLOW_PRIVATE=1 COMMANDO_PING_HOSTS="$(node scripts/docs-screenshots.mjs --ping-hosts)" \
COMMANDO_OIDC_ISSUER=http://127.0.0.1:8766/person COMMANDO_OIDC_CLIENT_ID=Supertext.PluginHealth.Admin.UI \
COMMANDO_SESSION_SECRET=local-session-secret-0123456789abcdef COMMANDO_DB_NAME=commando_docs npm run dev
COMMANDO_URL=http://127.0.0.1:3000 npm run docs:screenshots
```

Needs Playwright's Chromium (`npx playwright install chromium`, or `CHROME=/path/to/chrome`). Regenerate the screenshots in the same commit as UI changes.

## Deployment (Railway)

Railway builds the `Dockerfile` at the repo root. The image runs `scripts/migrate.mjs` and then the Next.js standalone server on `PORT` (8080 by default). Settings, the region and the healthcheck are set on the Railway service (Railway ignores `railway.json`); see `docs/INSTALLATION.md`.

Railway deploys every push to `main` through its GitHub app, which must have access to this repository (Supertext organization settings → Installations → Railway). After that access changes, reconnect the service's source once so Railway creates its push trigger again; until then, pushes build nothing and only a reconnect or a manual redeploy deploys.

## Dependency updates

- **Base images** in the Dockerfiles are pinned by digest (`image:tag@sha256:…`, OpenSSF Scorecard: *Pinned-Dependencies*), so a build always gets the image that was tested; Dependabot's `docker` entry updates the digests and patch tags weekly (major and minor lines are ignored: a new Node or PHP line, e.g. PHP 8.6, is a decision, because the CMS has to support it first). To change a base image by hand, take the new tag's digest from the registry.
Dependabot opens weekly pull requests (npm minor and patch grouped, GitHub Actions grouped, the Docker base image). Merge when CI is green. Not taken automatically:

- TypeScript 7 (native compiler): Next.js's type checking still needs 5.x.
- `@types/node` majors and the `node` image major: they follow the Node.js LTS line the image runs (22). Move both by hand.

## Code quality and security checks

- **OpenSSF Best Practices badge** ([project 17923](https://www.bestpractices.dev/projects/17923), badge in the README): a self-assessment on bestpractices.dev, edited by Remy's GitHub account. It points to `CONTRIBUTING.md`, `SECURITY.md`, the tests, CI and these checks; when one of them changes, update the answers there too.
- **Scorecard** workflow (`.github/workflows/scorecard.yml`; weekly, on every push to `main` and when branch protection changes): [OpenSSF Scorecard](https://scorecard.dev) scores the repo's security practices (pinned actions, token permissions, branch protection, dependency updates, static analysis); findings appear under *Security → Code scanning*, results are published to the public Scorecard API.
- **Checks** workflow (`.github/workflows/checks.yml`): [actionlint](https://github.com/rhysd/actionlint) and [zizmor](https://docs.zizmor.sh/) lint the workflows on every push and pull request; dependency review fails a pull request that adds a package with a known vulnerability (moderate or worse). Actions are pinned to commit SHAs. Locally: `pip install actionlint-py zizmor`, then `actionlint` and `zizmor --offline .github/workflows`.
- **Links** workflow (`.github/workflows/links.yml`): [lychee](https://lychee.cli.rs/) checks the links in all Markdown files weekly and when docs change on `main`; broken links open the issue "Broken links in the docs".
- **Security scan** workflow (`.github/workflows/security-scan.yml`; on code changes, pull requests, weekly on Monday and by hand): Semgrep (`p/default`, `p/typescript`, `p/react`, `p/nodejsscan`, `p/secrets`, `p/owasp-top-ten`, `p/github-actions`, `p/dockerfile`) fails on any finding; accepted ones carry a `nosemgrep: <rule> -- <reason>` comment on the line before. Dependabot waits 7 days after a release before proposing it (`cooldown`).
- `/.well-known/security.txt` (RFC 9116, a static file in `public/.well-known/`) names where to report a vulnerability: GitHub's private vulnerability reporting and support@supertext.com, with this repo's `SECURITY.md` as the policy. Its `Expires` date must be moved forward every year (the monthly security check reminds).
- **Headers:** every page gets a Content-Security-Policy with a fresh nonce per request (`src/proxy.ts`, `src/lib/csp.ts`): scripts only with the nonce (Next.js puts it on its own scripts) or loaded by them (`'strict-dynamic'`), styles, fonts and images from the app (style attributes allowed for React's `style={…}`), no plugins, no other `<base>`, forms only to the app, no framing. That needs dynamic rendering, which every page has anyway (the layout reads the session). Sign-out still reaches the Person Service: the server action's redirect is a navigation, not a form submission. `next.config.ts` adds HSTS (a year), a `Permissions-Policy`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin` and `noindex`. `npm run docs:screenshots` fails when the policy blocks anything on a page.
- TypeScript is analysed by CodeQL default setup; secret scanning with push protection is on (both set by Remy's setup script).
- The statistics API has one shared token (`COMMANDO_STATS_TOKEN`), not one per user: rotate it by changing the variable. It returns totals only, so a leaked token reveals no sites or clients.
- The report endpoint is public by design (plugins carry no credentials for the dashboard). It validates every field, limits bodies to 64 KB and reports to 60 per minute per IP. Anyone could send invented reports; treat the data as information, not as proof.

## Releasing

Releases are published by `.github/workflows/release.yml` when the version is officially bumped; nobody tags or creates releases by hand.

1. Check that `npm run typecheck && npm test && npm run test:integration` pass.
2. Move the *Unreleased* entries in `CHANGELOG.md` under a new `## [X.Y.Z] - YYYY-MM-DD` section, and keep an empty *Unreleased* above it.
3. Set the same version in `package.json` (the footer shows it, linked to the release).
4. Push to `main`. The workflow checks that `package.json` matches `CHANGELOG.md`, then tags `vX.Y.Z` and creates the GitHub release (0.x as pre-releases). Railway deploys every push to `main` independently of releases.

## Known limitations / roadmap

- **Plugin Health:** published to the package registries (npm, Packagist, PyPI, NuGet, Maven Central); until then plugins bundle a copy.
- **Callbacks:** the ping only proves reachability. Real callbacks from Supertext will need a signature the plugin can verify (e.g. HMAC with a secret exchanged in the report response) before the plugin acts on them.
- **Fixed outgoing addresses:** for customers whose firewalls only let known addresses in, the dashboard needs a static egress IP (Railway static outbound IPs) published in the plugins' installation guides.
- **Scheduled pings:** today pings follow reports and *Ping now*; a daily ping of all installations would catch sites that went dark without reporting.
- **Remote checks:** a later version answers reports with checks to run (e.g. "test the API key", "translate a sample") and receives their results. The response format already allows extra fields.
- **Authenticity:** reports aren't signed. If invented reports become a problem, plugins could sign with a key derived from the Supertext API key.
- No audit log of who changed a mapping or a note.
- The rate limit and the release cache live in memory: fine for one instance, not for several.
