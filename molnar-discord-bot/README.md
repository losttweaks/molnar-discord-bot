# Molnar Admin Discord Bot

Mirrors the Molnar admin dashboard inside Discord via slash commands.

## Setup
1. `cp .env.example .env` and fill in values.
   - `SUPABASE_SERVICE_ROLE_KEY` is in Lovable Cloud → Backend → Project Settings → API. **Keep it secret.**
   - `ADMIN_DISCORD_IDS` — your Discord user ID(s), comma separated.
2. `npm install`
3. `npm run register` — registers slash commands in your guild.
4. `npm start`

## Invite the bot
Discord Dev Portal → OAuth2 URL Generator → scopes `bot` + `applications.commands` → perms `Send Messages`, `Embed Links`, `Attach Files`, `Use Slash Commands`.

## Command groups
`/license`, `/session`, `/ban`, `/hwid`, `/user`, `/version`, `/storage`, `/activity`, `/ip`, `/stats`, `/status`, `/tools`.

Run `/help` in Discord for the full list. Every destructive command requires `confirm:true`. Every action is written to `admin_audit_log`.

## Hosting
Railway, Fly.io, Render, or any VPS. Just `node src/index.js` with the env vars set.
