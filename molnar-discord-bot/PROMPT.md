# Build Prompt — Molnar Admin Discord Bot

Paste this into any capable AI coding assistant to generate / extend the bot.

---

You are building a **Discord bot** that mirrors EVERY feature of the Molnar admin dashboard. The dashboard is a React app backed by Supabase (Lovable Cloud). The bot must let an admin do the same operations from Discord via slash commands.

## Stack
- Node.js 20+, `discord.js` v14, `@supabase/supabase-js` v2
- Single process, slash-command based, registered to one guild for fast iteration
- Use the Supabase **service role key** (bot is server-side, never exposed to users)

## Hard rules
1. **Auth gate**: every command checks the invoking Discord user ID against an `ADMIN_DISCORD_IDS` env allow-list. Reject otherwise with an ephemeral error.
2. All replies are **ephemeral** by default (only the admin sees them).
3. Never log secrets. Never echo full license keys publicly — mask as `XXXX••••-••••-XXXX` unless the admin uses a `reveal:true` option.
4. All writes call `admin_audit_log` (action, target_type, target_id, detail JSON) using the bot's service role.
5. For destructive actions (delete, kill, ban, reset HWID), require a `confirm:true` flag on the command.
6. Use Discord **embeds + buttons** for rich results, pagination (10 rows/page).
7. Long lists → attach a `.csv` file instead of embedding.

## Tables it must operate on
- `licenses` — list/search/create/edit/delete, toggle active, freeze/unfreeze, extend expiry, reset HWID, view history
- `key_batches` + `licenses` — generate N keys with tier (day/week/month/lifetime) and prefix
- `key_redemptions` — view who redeemed a key
- `active_sessions` — list live sessions, kill session (set `killed=true`, `killed_reason`, `killed_at`)
- `bans` — list/add/remove for type user|key|hwid|ip, with optional expiry
- `hwid_reset_requests` — list pending, approve (clears `licenses.hwid` + sets `last_hwid_reset_at`), deny
- `profiles` + `user_roles` — list users, promote/demote admin/moderator role, search by username
- `app_versions` — list, create new version row, set `is_latest`, edit changelog, delete
- `managed_links` (storage) — list, create, toggle active, delete, rotate download_filename. Use the existing `admin-storage-links` edge function via `supabase.functions.invoke` so business logic stays in one place.
- `auth_activity` — tail recent auth attempts with filters (success/fail, key, ip)
- `admin_audit_log` — tail admin actions
- `ip_intel` — lookup IP, show vpn/proxy/tor/risk
- `system_status` — read + post status updates
- `app_versions` stats + dashboard counters for `/stats`

## Commands (slash) — full surface
```
/license list [search] [tier] [active] [page]
/license show key:<k>
/license create tier:<day|week|month|lifetime> label:<...> [prefix] [duration_days]
/license generate tier batch_size:<n> [prefix] [note]
/license edit key:<k> [label] [tier] [duration_days] [active]
/license extend key:<k> days:<n>
/license freeze key:<k> reason:<...>
/license unfreeze key:<k>
/license reset-hwid key:<k> confirm:true
/license delete key:<k> confirm:true
/license reveal key:<k>            # full key + redemption history

/session list [search] [stale_only]
/session kill session_id:<id> reason:<...> confirm:true
/session killall key:<k> confirm:true

/ban list [type]
/ban add type:<user|key|hwid|ip> value:<v> reason:<...> [expires_in_days]
/ban remove id:<uuid> confirm:true

/hwid pending
/hwid approve id:<uuid>
/hwid deny id:<uuid> reason:<...>

/user list [search] [role]
/user role user_id:<uuid> role:<admin|moderator|user> action:<add|remove>
/user info user_id:<uuid>

/version list
/version create version:<v> download_url:<url> changelog:<...> [set_latest]
/version set-latest id:<n>
/version delete id:<n> confirm:true

/storage list
/storage create label:<...> bucket:<...> path:<...> [filename] [ttl]
/storage toggle id:<uuid>
/storage delete id:<uuid> confirm:true
/storage link id:<uuid>            # returns permanent download URL

/activity auth [success|fail|all] [key] [ip] [limit]
/activity audit [admin_id] [action] [limit]

/ip lookup ip:<addr>

/stats overview [range:24h|7d|30d]
/stats tiers

/status post message:<...> level:<info|warn|critical>
/status current

/tools hwid-search hwid:<...>
/tools ip-search ip:<...>
/tools key-search query:<...>
```

## Implementation requirements
- One file per command group in `src/commands/<group>.js`. Export `{ data, execute }` (SlashCommandBuilder + handler).
- `src/index.js` loads all command files, registers them via `REST` on startup against `GUILD_ID`, sets up the interaction handler with the admin gate + audit logger + error handler that always replies ephemerally.
- `src/lib/supabase.js` exports a service-role client.
- `src/lib/audit.js` exports `logAudit(adminDiscordId, action, targetType, targetId, detail)`.
- `src/lib/format.js` — `maskKey`, `fmtRelative`, `paginateEmbed`, `rowsToCsvAttachment`.
- `src/lib/gate.js` — `assertAdmin(interaction)` throws on non-admin.
- Wrap every `execute` in try/catch; on error reply `❌ <message>` ephemeral and `console.error`.
- Use Supabase RPCs where they exist (`has_role`, `can_reset_hwid`, `is_banned`).
- For `admin-storage-links`, invoke the edge function with a forged JWT? No — the bot uses the service role key directly; bypass the function and write to `managed_links` directly OR include the service-role JWT in `Authorization` when invoking. Prefer direct table writes for the bot.

## Env (.env)
```
DISCORD_TOKEN=
DISCORD_CLIENT_ID=
GUILD_ID=
ADMIN_DISCORD_IDS=123,456
SUPABASE_URL=https://tsewxdrajlevylbnjxco.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role>
```

## Deploy
- `npm i` then `node src/index.js`
- Host on Railway / Fly.io / a VPS. Set the env vars there.
- Invite URL scopes: `bot applications.commands`, perms: Send Messages, Embed Links, Attach Files.

Build it now. Produce every file in full. Do not stub.
