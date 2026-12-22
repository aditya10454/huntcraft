# Put HuntCraft online

You need free accounts on GitHub, Neon (database) and Render (hosting).

1. **Unzip** huntcraft.zip on your computer.
2. **GitHub:** create a new repository named `huntcraft`. Choose "uploading an existing file", then drag in everything inside the huntcraft folder, including the `public` folder. Commit.
3. **Neon (neon.com):** create a project. Click "Connect" and copy the connection string (it starts with `postgresql://`). Keep it private.
4. **Render (render.com):** New > Web Service > choose your repository.
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: Free
   - Environment variable: `DATABASE_URL` = the Neon string
5. Deploy. Open the address Render gives you and try the sample hunt.

Without `DATABASE_URL`, hunts are erased whenever the free server sleeps, so don't skip it.

## Connect it to Claude
1. In Claude, go to Customize > Connectors > Add custom connector. (The Free plan allows one.)
2. URL: `https://YOUR-APP.onrender.com/mcp`. Authentication: No sign-in.
3. In a new chat, ask: **"Use HuntCraft to make a 4-stop space treasure hunt for my office."**
4. Open the host link Claude gives you, edit a riddle, Save, then Publish.

## What to submit
- **Live app:** `https://YOUR-APP.onrender.com` (no login needed)
- **MCP link:** `https://YOUR-APP.onrender.com/mcp`, with the connect steps above
- **Video:** your link
- **Note for reviewers:** "The free server sleeps when idle, so the first load can take about a minute. Sample hunt host page: /host.html?h=demo#demo"

## Before recording and submitting
- Open the app a minute early to wake it.
- Test the whole flow once on your phone.

## Limits of this first version
No payments or user accounts. Anyone with the MCP link can create a hunt, and anyone with a host link can edit that hunt.
