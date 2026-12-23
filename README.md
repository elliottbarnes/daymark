# Daymark

[Open the Avalon daylight planner](https://elliottbarnes.ca/daymark/) · [Elliott Barnes](https://elliottbarnes.ca/#daymark)

**When will there be enough light after work?** Pick a place on Newfoundland’s Avalon Peninsula, choose a date, then enter when you’re free and how much time you need. Daymark finds the first complete window, even if it’s months away. Switch to morning or evening gold to plan a photo outing. Save a single event to your calendar with **Save .ics**.

For example, start at Signal Hill on December 23, 2026 and look for 30 minutes of daylight from 5 pm. The first fit is February 20, 2027, 5 to 5:30 pm NST. The previous day’s sunset rounds to 5:30 pm but comes a few seconds too early. Open the next available day to compare it with the rest of that week.

The date picker supports 2020 through 2099. Browsing a past week still works. The outing planner skips elapsed time and looks forward at most 366 days, including its starting day. Each light mode remembers its own start time until reload.

## How the estimates work

- The [solar module](site/solar.js) uses [US Naval Observatory solar coordinates](https://aa.usno.navy.mil/faq/sun_approx). Each crossing gets three passes to account for changes in declination and the equation of time during the day.
- The [rise, set and twilight conventions](https://aa.usno.navy.mil/faq/RST_defs) place the Sun’s centre at −50 arcminutes for sunrise and sunset and −6° for civil twilight. Daymark uses the sunlit portion of golden hour, from visible sunrise to +6° and from +6° to visible sunset. Bearings are relative to true north. The coastline and arc are original illustrations.
- The display rounds solar events to the nearest minute. The planner rounds interval starts up and ends down. The one-event [iCalendar](https://www.rfc-editor.org/rfc/rfc5545) file stores UTC instants, so an imported event observes the correct offset even on clock-change days. The web view follows the browser’s time zone data for `America/St_Johns`.
- The calculation assumes an open horizon. Local terrain, fog, cloud, elevation and atmospheric refraction can all change the light you see. A matching time says nothing about weather or access to a location.

### Reference data

The tests include civil dawn, sunrise, solar transit, sunset and civil dusk from the [USNO one-day API](https://aa.usno.navy.mil/data/api) for seven location and date combinations. To reproduce the [Signal Hill example](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-23&coords=47.5721,-52.6804&tz=-3.5), replace the date and coordinates with values from the test and location table. Use `tz=-3.5` for NST and `tz=-2.5` for NDT. The app and the tests run without contacting this API. The tests allow one minute of rounding difference.

Coordinates come from Natural Resources Canada’s Canadian Geographical Names Database, rounded to four decimal places. Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

| Avalon location | CGNDB record |
| --- | --- |
| Signal Hill, St. John’s | [AATEW](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AATEW) |
| Cape Spear | [AAYZY](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AAYZY) |
| Witless Bay | [AAXRG](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AAXRG) |
| Ferryland | [AAGUG](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AAGUG) |
| Cape Race | [AARVY](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AARVY) |
| Cape St. Mary’s | [AAWGD](https://geonames.nrcan.gc.ca/search-place-names/unique?id=AAWGD) |
| Bay Roberts | [ABAUE](https://geonames.nrcan.gc.ca/search-place-names/unique?id=ABAUE) |

## Compare across the peninsula

Use **Compare spots** to see the seven locations ranked by latest sunset. Choose a place from the table to bring its times into the planner. For example, on December 23, 2026 the estimated sunset at Cape St. Mary’s is nine minutes later than at Signal Hill. Compare that difference with your travel time before setting out.

### Run the full stack

Use Node.js 24. The app and build have no package dependencies. From the repository root, run these commands.

```sh
npm run check
npm run build
npm start
```

Visit [the local server](http://127.0.0.1:4173/). Set `PORT` to use a different port. The server binds only to IPv4 loopback and accepts localhost or loopback host headers. Press Ctrl+C to stop it.

[server.mjs](server.mjs) serves the five files named in [assets.mjs](assets.mjs) and routes comparison requests to [api/daylight.js](api/daylight.js). The HTML response selects the dynamic data source in this preview. The server rejects arbitrary paths and file uploads. The service never reads an image, looks up the visitor’s location, stores planner data or calls a third-party API.

### API example

```sh
curl --fail --silent 'http://127.0.0.1:4173/api/daylight?date=2026-12-23'
```

The response has a date, `timeZone` set to `America/St_Johns`, and a `spots` array. Its first record for that request is shown below. Times are Newfoundland wall-clock values in 24-hour format. Ties in sunset time put the earlier sunrise first.

```json
{
  "id": "AAWGD",
  "name": "Cape St. Mary’s",
  "sunrise": "07:50",
  "morningEnd": "08:42",
  "eveningStart": "15:30",
  "sunset": "16:22",
  "daylightMinutes": 512
}
```

Only GET with a single literal `date=YYYY-MM-DD` is accepted. Missing, repeated, unknown or invalid parameters and requests carrying bodies return 400. Other methods return 405. The handler only computes the seven listed CGNDB locations. Each response has a fixed amount of work, with no database or session.

### Hosted release on Firebase

The public site serves precomputed responses under [elliottbarnes.ca/daymark/](https://elliottbarnes.ca/daymark/). The [build](build.mjs) copies only the five allowed assets from `site/` to `dist/` and generates 12 small monthly JSON files using the same solar calculation as the server. The [portfolio repository](https://github.com/elliottbarnes/my-website) bundles this directory under `daymark/` in its checked Firebase Hosting release. No public function, billing setup or separate hosting account is required.

For a static preview after building, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open [the preview](http://127.0.0.1:8080/). The preview uses the same relative URLs as the portfolio mount.

The [December archive](https://elliottbarnes.ca/daymark/api/daylight/2026-12.json) illustrates the format. Each payload has `month`, `ids` and `days`. For the third calendar day, read `days[2]`. Its entries follow the CGNDB order in `ids`. Each entry contains four integers in local minutes after midnight, in order of sunrise, end of morning gold, start of evening gold and sunset. The browser reconstructs and sorts the seven rows. Archive dates are pinned to December 2026 through November 2027 for reproducible releases. Move `archiveStart` in [solar.js](site/solar.js) to roll that range forward and update the corresponding coverage fixtures.

Choosing a date outside the archive skips the request and runs the calculation on the device. Missing, malformed, stale and timed-out responses also fall back to the same local calculation. The planner always works independently of this optional comparison after the page loads.

### Privacy boundaries

- The hosting provider receives normal page and file requests. The comparison runs only on demand. Production requests a **month**. The local development API receives only a **date**. Standard web-server metadata such as network addresses may be visible to the host.
- The planner keeps the selected place, availability, duration and calendar file on your device. Saving an event downloads one file. Importing it shares its contents with the calendar you choose.
- There are no logins, analytics, cloud models, tracking scripts, API keys or geolocation permissions. The comparison request omits credentials and referrer information, stays on the same origin, rejects redirects and stops waiting after four seconds. API content is validated before display. The HTML policy permits same-origin code, styles, images and connections and disallows forms, frames and embedded objects.

### Testing

`npm run check` exercises the numerical references, all seven places through a leap year, clock changes, calendar syntax, input rejection, static allowlist, security headers and fallback behaviour. It regenerates all 365 archive dates in an isolated temporary directory, checks parity with the server calculation and compares the bytes from two builds.

The optional mobile suite needs Playwright with Chromium and WebKit installed in a development environment. After `npm run build`, run `node checks/mobile.cjs` with Playwright on the Node module search path. It checks both the real loopback server and simulated portfolio deployment at four widths from 320 to 1280 pixels. It covers keyboard comparison, switching spots, a calendar download and a zone change with a visitor browsing from another time zone.
