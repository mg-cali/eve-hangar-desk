# MG's Eve Online Tool

Local hangar command desk for [EVE Online](https://www.eveonline.com/). It runs on your computer at [http://localhost:17421](http://localhost:17421) and talks to CCP's EVE SSO and ESI from that address.

This is a fan-made tool. It is not affiliated with, endorsed by, or maintained by CCP Games. CCP hf. is not responsible for this software or for anything it does to data you choose to sync.

© 2014 CCP hf. All rights reserved. "EVE", "EVE Online", "CCP", and all related logos and images are trademarks or registered trademarks of CCP hf.

## What it does

Four desks, one local process:

| Desk     | Route       | What the code does                                                                                                                                                                                                                                                                                                                                           |
| -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Command  | `/`         | Roster of linked characters, sorted by skill points. Combined wallet and hangar estimated value, sync health, and a card per character with location, ship, online state, and the skill in training.                                                                                                                                                         |
| Hangar   | `/hangar`   | Synced assets by location, by type, or as a table. Search covers item, station, and system names. Estimated value uses ESI market prices cached in the local database.                                                                                                                                                                                       |
| Jita     | `/jita`     | Market browser for Jita IV - Moon 4 - Caldari Navy Assembly Plant (station `60003760`, system `30000142`, The Forge region `10000002`). Search a type, read that station's orders from the Forge order book, read 90 days of Forge history, and pin a watch list. With a linked character, search uses ESI and matches prefixes. With no linked character, search is an exact public name only (`Rifter` matches, `Rif` does not). A linked character who is logged into the game can open the in-game market details window. |
| Industry | `/industry` | Search a type and expand its recipe to raw materials. The tree covers manufacturing, reaction, and planetary recipes bundled in `src/lib/eve/sde/recipes.json` (5,028 recipes). Each line is priced from the Jita 4-4 book.                                                                                                                                  |

Character login requests only the scopes in `EVE_SCOPES` (`src/lib/eve/constants.ts`):

- `esi-assets.read_assets.v1`
- `esi-wallet.read_character_wallet.v1`
- `esi-location.read_location.v1`
- `esi-location.read_ship_type.v1`
- `esi-location.read_online.v1`
- `esi-skills.read_skills.v1`
- `esi-skills.read_skillqueue.v1`
- `esi-universe.read_structures.v1`
- `esi-search.search_structures.v1` (Jita type search when a character is linked)
- `esi-ui.open_window.v1` (open the in-game market window)

It does not request mail, fleet, contact, fitting, waypoint, planet, or corporation-director scopes. The calls the desks make are:

- Character assets, wallet, location, ship, skills, skill queue, and online status
- Public character, corporation, universe names, types, groups, categories, stations, systems, and structure lookup
- Forge region orders and history, and the public market-price list
- `POST /ui/openwindow/marketdetails/` when you open a Jita type in the client

CCP keeps only the scopes you approve on that login. Ticking boxes on the developer application does not rewrite a token that was already issued. Characters linked before a scope was added have to be linked again.

Nothing here is sent to a server of this project. ESI responses, access tokens, and refresh tokens stay in the local database described below.

## Tech stack

- [Node.js 22](https://nodejs.org/) or newer (`start.bat` checks for that)
- [React 19](https://react.dev/) and [TanStack Start](https://tanstack.com/start) (Router, Query, server functions) on [Vite](https://vite.dev/)
- Local sign-in is off. `npm run desk` and `npm run dev` use the built-in dev user (`dev-user` / `dev@example.com`) on localhost. Character access is EVE SSO only. Refresh tokens and a saved client secret are encrypted in the local database (`EVE_DATA_KEY`, or a generated `token.key` next to the database)
- [PGLite](https://pglite.dev/) (Postgres in WebAssembly) as the default database. If `DATABASE_URL` is set, the same SQL uses Neon instead
- EVE SSO v2 (`https://login.eveonline.com`) with PKCE, and ESI at `https://esi.evetech.net` with `X-Compatibility-Date: 2026-08-18`
- Type icons, renders, portraits, and corporation logos are loaded from `https://images.evetech.net` in the browser. IBM Plex is self-hosted. They are not loaded from a third-party script or font host

## Architecture

```
browser (localhost:17421)
  command / hangar / jita / industry  →  TanStack server functions
                                              │
                                              ├─ sso.server.ts    EVE SSO (PKCE, token refresh)
                                              ├─ esi.server.ts    ESI
                                              ├─ sync.server.ts   assets + command snapshot
                                              ├─ market.server.ts Forge orders, history, watch list
                                              └─ industry.server.ts recipe tree + Jita prices
                                              │
                                              └─ PGLite file on disk
                                                 (or Neon when DATABASE_URL is set)
```

The callback URL is a constant, not the page you happen to have open:

`http://localhost:17421/api/eve/callback`

`npm run dev` listens on port **8080**. EVE SSO will not return there. Use `npm run desk` (or `start.bat` on Windows).

On first launch the database is created outside the git checkout so a later `git pull` or `git clean` does not delete linked characters:

| Platform        | Path                                 |
| --------------- | ------------------------------------ |
| Windows         | `%LOCALAPPDATA%\MGs Eve Tool\pglite` |
| macOS and Linux | `~/.mgs-eve-online-tool/pglite`      |
| Override        | `PGLITE_DATA_DIR`                    |

An older checkout used `data/pglite` inside the repo. If that folder already contains a database and the outside folder does not, the app copies it once. `data/` is gitignored. That database holds the EVE client secret if you pasted one, access tokens, refresh tokens, character names and ids, corporation and alliance names, wallet, skills, and the asset list. Do not publish it.

## Run it locally

1. Accept CCP's Developer License Agreement and create an application at [developers.eveonline.com/applications](https://developers.eveonline.com/applications). The agreement is at [developers.eveonline.com/license-agreement](https://developers.eveonline.com/license-agreement). Registering is what accepts it. Cloning this repository does not.
2. Set the callback URL to exactly `http://localhost:17421/api/eve/callback` (`http`, `localhost`, no trailing slash, not `127.0.0.1`).
3. Choose a native / PKCE application unless you need a confidential web application. A native application has a client ID and no secret. A confidential application also has a secret.
4. Clone this repository, then:

```bash
cp .env.example .env
```

Put the client ID in `EVE_CLIENT_ID`. Put the secret in `EVE_CLIENT_SECRET` only when the application is confidential. You can leave both blank and paste them in the **Link EVE Online** dialog instead. The dialog stores them in the local database. `.env` is gitignored.

```bash
npm install
npm run desk
```

On Windows, `start.bat` does the install if `node_modules` is missing, then starts the desk and opens the browser. `stop.bat` asks the process to checkpoint PGLite and exit.

5. Open [http://localhost:17421](http://localhost:17421). Use the same host word as the callback (`localhost`).
6. Open **Link EVE Online**, save the client ID if it is not already filled from `.env`, then **Authorize character**. Repeat for each character. **Sync ESI** pulls assets and the command snapshot.

There is no demo roster in the repository. The UI is empty until a character is linked. Unit tests use short fictional names (`Ann`, `Bo`, `Zed`) and numeric ids. They are not accounts.

### Checks

```bash
npm test
npm run typecheck
npm run build
```

`npm run build` produces the TanStack/Vite output and runs SQL migrations. It does not start the desk.

## License

Application source is [MIT](LICENSE), copyright 2026 Moshe Goldstein.

That grant does not cover CCP's game data, marks, or image server. Details are in [NOTICE](NOTICE).

CCP's developer license and MIT disagree on commercial use. MIT allows selling copies of the code this repository owns. CCP's agreement, which you accept to create an application and call ESI, is for a non-commercial tool that enhances EVE Online, with the exceptions CCP lists (in-game ISK, voluntary donations that do not gate the tool, and ordinary ads). This project is not monetized. Publishing the source under MIT does not give a downstream user CCP's permission to charge for an ESI-backed version.

`src/lib/eve/sde/recipes.json` is compiled static data (type ids and quantities), not a character's assets. It stays under CCP's license.

`public/og.jpg` is a generated share card. It shows the words "EVE ONLINE" and a spaceship scene. It is not an official CCP image file, and the trademark in it is still CCP's. `public/favicon.svg` is an original geometric mark, not the EVE logo.

Do not describe this tool as an official CCP product. Do not combine the EVE logo with other marks. The proprietary notice CCP requires is at the top of this file and in NOTICE.
