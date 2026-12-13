# All-in-One SMP Discord Bot (Node.js + discord.js v14)

## Setup
1. Create an app at https://discord.com/developers/applications → **Bot** tab → copy the token.
   Enable the **Server Members Intent** and **Message Content Intent**.
2. `cp .env.example .env` and fill in `TOKEN` and `CLIENT_ID` (put your test server ID in `GUILD_ID` for instant command registration).
3. `npm install`
4. `npm run deploy` (registers slash commands) then `npm start`.
5. Invite the bot with the `bot` + `applications.commands` scopes and **Administrator** (or Manage Roles/Channels/Messages, Ban/Kick/Moderate Members).
6. In Discord run (admin): `/setup roles`, `/setup channels`, `/setup logs`, `/setup tickets panel:#tickets`, `/setup minecraft`.

Keep the bot's role **above** the staff roles it needs to manage.
Data is stored in `data/db.json` (back this file up!).

## Ticket categories
General Support · Staff Report · Bug Report · Higher Ups · Other Inquiries (edit with `/ticketcategory`).
`/ticketrole add <category> <role>` controls which roles see each category (Higher Ups defaults to higher-up + admin roles only).

## Minecraft bridge (chat sync, stats, verification, store delivery)
The bot runs an HTTP server on `BRIDGE_PORT` (default 3001). A plugin on your Minecraft server talks to it.
Every request needs headers `X-Guild-Id` and `X-Secret` (shown by `/setup minecraft`).

| Endpoint | Body | Purpose |
|---|---|---|
| `POST /chat` | `{player, message}` | MC chat → Discord |
| `POST /event` | `{type: join\|quit\|death\|advancement, player, message?}` | Join/leave/death feed + history |
| `POST /stats` | `{players:[{name,uuid,kills,deaths,playtime(minutes),balance}], online:[names]}` | Powers /stats, leaderboards |
| `POST /verify` | `{player, code, uuid?}` | In-game `/link <code>` verification |
| `GET /poll` | – | Plugin polls every 1–2s → `{chat:[{author,content}], commands:["lp user X parent set vip"]}` (Discord chat → MC, and store deliveries to run as console commands) |

`/mcstatus`, `/online`, `/serverinfo`, `/player` and the status channel work **without** a plugin (they use api.mcsrvstat.us / Mojang).

## Notes
- Rank cards / welcome images use `@napi-rs/canvas` and need system fonts; if unavailable the bot falls back to embeds.
- Command access: set `/config permission command:<name> action:add role:<role>` to override defaults.
