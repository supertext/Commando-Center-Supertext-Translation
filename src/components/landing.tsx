import { APP_REPO } from '@/lib/version';

/** Public links on the start page (all open in a new tab). */
export const LINKS = {
  supertext: 'https://www.supertext.com',
  integrations: 'https://integrations.supertext.com',
  statistics: 'https://integrations.supertext.com/statistics',
  repo: APP_REPO,
  library: `${APP_REPO}/tree/main/plugin-health`,
  protocol: `${APP_REPO}/blob/main/docs/DEVELOPER.md#report-protocol`,
};

const FEATURES: { title: string; text: string }[] = [
  {
    title: 'Every installation at a glance',
    text: 'Which plugin version, CMS or shop version and runtime each site runs, and when it last reported. Outdated plugins stand out against the latest release on GitHub.',
  },
  {
    title: 'API key checks',
    text: 'The plugins check their Supertext API key when settings are saved and report the result, so support sees an invalid or missing key before the customer calls.',
  },
  {
    title: 'Reachability',
    text: 'A short ping to the plugin’s own endpoint shows whether Supertext can reach the site, how fast it answers and whether a firewall is in the way.',
  },
  {
    title: 'Clients and history',
    text: 'Staff map installations to Supertext clients and see every upgrade, settings change and key problem in each installation’s history.',
  },
  {
    title: 'Configuration on request',
    text: 'When support needs it, an administrator can send the site’s installed plugins and its language mapping with one button: by hand, never automatically.',
  },
  {
    title: 'Statistics',
    text: 'Totals only, without sites or clients: installations, versions and languages per plugin. They feed the public statistics page of Supertext Integrations.',
  },
];

const SENT: [string, string][] = [
  ['Site address', 'The installation’s base URL, which identifies it'],
  ['Versions', 'Of the Supertext plugin, the CMS or shop, the runtime (PHP, Node.js, …) and the Supertext SDK'],
  ['API key status', 'Whether a key is set and the result of its check (ok, invalid, missing, …), per named key'],
  ['Event', 'Installed, settings saved, upgraded, key check changed'],
  ['Ping address', 'The plugin’s public endpoint for the reachability check'],
  ['Only on request', 'Installed plugins and themes (name, version, active) and the language mapping (CMS language → Supertext language)'],
];

const NEVER = [
  'API keys or passwords, not even a hash',
  'Content, translations or files',
  'Names, e-mail addresses or other personal data of editors or visitors',
  'The sender’s IP address (used only for rate limiting, never stored)',
];

const SAMPLE = `{
  "schema": 1,
  "event": "settings_saved",
  "site_url": "https://www.example.ch/",
  "plugin": {
    "name": "Typo3-Supertext-Translation",
    "version": "0.4.0"
  },
  "system": { "name": "TYPO3", "version": "13.4.2" },
  "runtime": { "name": "PHP", "version": "8.3.12" },
  "sdk_version": "0.3.0",
  "api_key_configured": true,
  "api_key_check": {
    "status": "ok",
    "checked_at": "2026-10-13T09:15:00+02:00",
    "http_status": 200
  },
  "callback": {
    "url": "https://www.example.ch/supertext/ping"
  }
}`;

/** The public start page at `/` for visitors who aren't signed in: what Plugin Health does and what the plugins send. */
export default function Landing() {
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Supertext Plugin Health</p>
          <h1>Know how every Supertext plugin is doing.</h1>
          <p className="lead">
            Supertext’s translation plugins for WordPress, TYPO3, Shopify, HubSpot and more than 25 other systems report
            their versions and the state of their API key here. Supertext support sees at once which site runs what, which
            plugins need an update and where a key or a firewall is in the way.
          </p>
          <div className="row">
            <a className="button primary" href={LINKS.integrations} target="_blank" rel="noopener">
              All Supertext integrations
            </a>
            <a className="button" href={LINKS.repo} target="_blank" rel="noopener">
              Source on GitHub
            </a>
          </div>
        </div>
        <figure className="card sample">
          <figcaption>An example report, as a plugin sends it</figcaption>
          <pre>
            <code>{SAMPLE}</code>
          </pre>
        </figure>
      </section>

      <section aria-labelledby="features">
        <h2 id="features">What it does</h2>
        <div className="features">
          {FEATURES.map((f) => (
            <div className="card feature" key={f.title}>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="tracked">
        <h2 id="tracked">What the plugins send</h2>
        <p className="sub">
          Reports go from the plugin’s server to Supertext when its settings are saved, after an update and when the API key
          check changes. Administrators can turn them off with <i>Send version information to Supertext</i> in the plugin’s
          settings.
        </p>
        <div className="tracked">
          <div className="card">
            <h3>Sent</h3>
            <table>
              <tbody>
                {SENT.map(([what, detail]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td>{detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card never">
            <h3>Never sent or stored</h3>
            <ul>
              {NEVER.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="open">
        <h2 id="open">Open source</h2>
        <p className="sub">
          The dashboard and the reporting library the plugins share are MIT-licensed. The library exists in TypeScript, PHP,
          Python, .NET and Java and follows one written protocol, so every plugin reports the same way.
        </p>
        <div className="row">
          <a className="link" href={LINKS.repo} target="_blank" rel="noopener">
            Plugin Health on GitHub
          </a>
          <a className="link" href={LINKS.library} target="_blank" rel="noopener">
            The reporting library
          </a>
          <a className="link" href={LINKS.protocol} target="_blank" rel="noopener">
            The report protocol
          </a>
        </div>
      </section>

      <section className="card cta" aria-labelledby="more">
        <h2 id="more">Translate your website with Supertext</h2>
        <p>
          AI and professional translation from Switzerland, right in the system you already use. See every plugin, the
          roadmap and the live statistics on Supertext Integrations.
        </p>
        <div className="row">
          <a className="button primary" href={LINKS.integrations} target="_blank" rel="noopener">
            Supertext Integrations
          </a>
          <a className="button" href={LINKS.statistics} target="_blank" rel="noopener">
            Statistics
          </a>
          <a className="button" href={LINKS.supertext} target="_blank" rel="noopener">
            supertext.com
          </a>
        </div>
      </section>
    </div>
  );
}
