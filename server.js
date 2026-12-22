// HuntCraft: Claude writes the treasure hunt, this app runs it. No AI in here.
import express from "express";
import crypto from "node:crypto";
import QRCode from "qrcode";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { load, save } from "./store.js";

const state = await load();
const HINT_PENALTY = 60; // seconds added to a team's time
const THEMES = ["pirate", "space", "jungle", "mystery"];
const id = (n = 4) => crypto.randomBytes(n).toString("hex");

const clueShape = z.object({
  place: z.string().min(1).max(80).describe("Short name of the stop, shown only after it is solved"),
  riddle: z.string().min(1).max(600),
  answer: z.string().min(1).max(120).describe("Accepted answer. Separate alternatives with |"),
  hint: z.string().max(300).default(""),
});
const huntShape = {
  title: z.string().min(1).max(100),
  intro: z.string().max(600).default("").describe("Short story that opens the hunt"),
  theme: z.enum(THEMES).default("pirate"),
  clues: z.array(clueShape).min(2).max(20),
};
const huntSchema = z.object(huntShape);

async function createHunt(input, fixed = {}) {
  if (Object.keys(state.hunts).length >= 500) throw new Error("This demo server is full.");
  const hunt = { id: id(), key: id(12), ...huntSchema.parse(input), published: false, teams: {}, ...fixed };
  state.hunts[hunt.id] = hunt;
  await save(state);
  return hunt;
}

function findHunt(huntId) {
  return Object.hasOwn(state.hunts, huntId) ? state.hunts[huntId] : null;
}

function leaderboard(hunt) {
  return Object.values(hunt.teams)
    .map((t) => {
      const solved = Math.min(t.solved, hunt.clues.length);
      const finished = t.finishedAt != null;
      const seconds = Math.round(((t.finishedAt ?? Date.now()) - t.startedAt) / 1000) + t.hints.length * HINT_PENALTY;
      return { name: t.name, solved, total: hunt.clues.length, finished, seconds, hints: t.hints.length };
    })
    .sort((a, b) => b.finished - a.finished || b.solved - a.solved || a.seconds - b.seconds);
}

const links = (base, h) => ({
  host_link: `${base}/host.html?h=${h.id}#${h.key}`,
  player_link: `${base}/play.html?h=${h.id}`,
});

// ---------- MCP: the actions Claude can use ----------
function mcpServer(base) {
  const server = new McpServer({ name: "huntcraft", version: "1.0.0" });
  const reply = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });
  const fail = (msg) => ({ isError: true, content: [{ type: "text", text: msg }] });
  const access = { hunt_id: z.string(), edit_key: z.string().describe("The part of the host link after #") };
  const owned = ({ hunt_id, edit_key }) => {
    const h = findHunt(hunt_id);
    return h && h.key === edit_key ? h : null;
  };

  server.registerTool("create_hunt", {
    description: "Create a treasure hunt in HuntCraft. Write the story, riddles, answers and hints yourself. " +
      "Answers should be short and unambiguous. The hunt starts as a draft: give the user the host_link so they can check, edit and publish it.",
    inputSchema: huntShape,
  }, async (input) => {
    const h = await createHunt(input);
    return reply({ hunt_id: h.id, status: "draft", ...links(base, h) });
  });

  server.registerTool("get_hunt", {
    description: "Read a hunt, including any edits the host made in the app.",
    inputSchema: access,
  }, async (a) => {
    const h = owned(a);
    if (!h) return fail("Hunt not found, or wrong edit key.");
    const { title, intro, theme, clues, published } = h;
    return reply({ title, intro, theme, clues, published, ...links(base, h) });
  });

  server.registerTool("update_hunt", {
    description: "Replace the title, story, theme or clues of an existing hunt. Send only what changes.",
    inputSchema: {
      ...access,
      title: huntShape.title.optional(),
      intro: z.string().max(600).optional(),
      theme: z.enum(THEMES).optional(),
      clues: z.array(clueShape).min(2).max(20).optional(),
    },
  }, async ({ hunt_id, edit_key, ...changes }) => {
    const h = owned({ hunt_id, edit_key });
    if (!h) return fail("Hunt not found, or wrong edit key.");
    Object.assign(h, Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)));
    await save(state);
    return reply({ updated: true, ...links(base, h) });
  });

  server.registerTool("get_leaderboard", {
    description: "See how each team is doing in a hunt.",
    inputSchema: access,
  }, async (a) => {
    const h = owned(a);
    return h ? reply({ title: h.title, teams: leaderboard(h) }) : fail("Hunt not found, or wrong edit key.");
  });

  return server;
}

// ---------- Web app ----------
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "200kb" }));
app.use(express.static("public"));
const baseUrl = (req) => process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;

app.post("/mcp", async (req, res) => {
  const server = mcpServer(baseUrl(req));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (req, res) => res.status(405).set("Allow", "POST").end());

app.param("hunt", (req, res, next, huntId) => {
  req.hunt = findHunt(huntId);
  req.hunt ? next() : res.status(404).json({ error: "Hunt not found" });
});
const host = (req, res, next) =>
  req.get("x-edit-key") === req.hunt.key ? next() : res.status(403).json({ error: "Wrong host link" });

app.get("/api/host/:hunt", host, async (req, res) => {
  const { key, teams, ...hunt } = req.hunt;
  const player = links(baseUrl(req), req.hunt).player_link;
  res.json({ ...hunt, player_link: player, qr: await QRCode.toDataURL(player, { margin: 1, width: 240 }), teams: leaderboard(req.hunt) });
});

app.put("/api/host/:hunt", host, async (req, res) => {
  const parsed = huntSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Each stop needs a name, riddle and answer. Use 2 to 20 stops." });
  Object.assign(req.hunt, parsed.data, { published: !!req.body.published });
  await save(state);
  res.json({ ok: true });
});

app.delete("/api/host/:hunt/teams", host, async (req, res) => {
  req.hunt.teams = {};
  await save(state);
  res.json({ ok: true });
});

// What a player may see. Riddles ahead and all answers stay on the server.
function playerView(hunt, team) {
  const view = { title: hunt.title, intro: hunt.intro, theme: hunt.theme, total: hunt.clues.length };
  if (!team) return view;
  const solved = Math.min(team.solved, hunt.clues.length);
  const clue = team.finishedAt == null ? hunt.clues[solved] : null;
  return {
    ...view, solved, team: team.name, finished: team.finishedAt != null,
    places: hunt.clues.slice(0, solved).map((c) => c.place),
    riddle: clue?.riddle, hasHint: !!clue?.hint,
    hint: clue && team.hints.includes(solved) ? clue.hint : null,
  };
}

const published = (req, res, next) =>
  req.hunt.published ? next() : res.status(403).json({ error: "The host has not published this hunt yet." });
const teamOf = (req, res, next) => {
  const t = req.get("x-team") || "";
  req.team = Object.hasOwn(req.hunt.teams, t) ? req.hunt.teams[t] : null;
  req.team ? next() : res.status(401).json({ error: "Join the hunt first" });
};

app.get("/api/play/:hunt", published, (req, res) => {
  const t = req.get("x-team") || "";
  res.json(playerView(req.hunt, Object.hasOwn(req.hunt.teams, t) ? req.hunt.teams[t] : null));
});

app.post("/api/play/:hunt/join", published, async (req, res) => {
  const name = String(req.body?.name ?? "").trim().slice(0, 30);
  if (!name) return res.status(400).json({ error: "Type a team name" });
  const all = Object.values(req.hunt.teams);
  if (all.length >= 100) return res.status(400).json({ error: "This hunt is full" });
  if (all.some((t) => t.name.toLowerCase() === name.toLowerCase()))
    return res.status(400).json({ error: "That team name is taken" });
  const token = id(8);
  req.hunt.teams[token] = { name, solved: 0, hints: [], startedAt: Date.now(), finishedAt: null };
  await save(state);
  res.json({ token });
});

const normalise = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

app.post("/api/play/:hunt/answer", published, teamOf, async (req, res) => {
  const { hunt, team } = req;
  // "stop" guards against two teammates submitting the same stop twice.
  if (team.finishedAt != null || req.body?.stop !== team.solved) return res.json({ correct: false, stale: true });
  const given = normalise(req.body?.answer ?? "");
  const correct = !!given && hunt.clues[team.solved]?.answer.split("|").some((a) => normalise(a) === given);
  if (correct) {
    team.solved += 1;
    if (team.solved >= hunt.clues.length) team.finishedAt = Date.now();
    await save(state);
  }
  res.json({ correct });
});

app.post("/api/play/:hunt/hint", published, teamOf, async (req, res) => {
  const { team, hunt } = req;
  if (team.finishedAt == null && hunt.clues[team.solved]?.hint && !team.hints.includes(team.solved)) {
    team.hints.push(team.solved);
    await save(state);
  }
  res.json(playerView(hunt, team));
});

app.get("/api/board/:hunt", published, (req, res) =>
  res.json({ title: req.hunt.title, theme: req.hunt.theme, teams: leaderboard(req.hunt) }));

// A ready-made hunt so visitors can try the app without Claude.
if (!findHunt("demo")) {
  await createHunt({
    title: "The Lost Coffee Treasure", theme: "pirate",
    intro: "Captain Bean hid her last sack of golden coffee somewhere in this office. Follow her clues before the other crews do.",
    clues: [
      { place: "The Kettle", riddle: "I scream when I am ready and I warm your morning cup. What am I?", answer: "kettle|a kettle|the kettle", hint: "You find me in the pantry." },
      { place: "The Keyboard", riddle: "I have many keys but open no doors. What am I?", answer: "keyboard|a keyboard", hint: "You are probably touching one." },
      { place: "The Clock", riddle: "I have hands but cannot clap. What am I?", answer: "clock|a clock|watch|a watch", hint: "Look up on the wall." },
    ],
  }, { id: "demo", key: "demo", published: true });
}

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`HuntCraft running on http://localhost:${port}`));
