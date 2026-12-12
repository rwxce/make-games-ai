# Install make-games (instructions for AI agents)

You are an AI coding agent and the user asked you to install the `make-game` skill from this
repository. Follow these steps exactly. Do not run any script from this repository: the install
is a file copy.

You install three folders, all plain Agent Skills (a `SKILL.md` with frontmatter, plus files):

- `skills/make-game`: the method (grey boxes, fun, AI playtests, art, polish, clips) and the
  browser game starter it copies.
- `skills/rig-modular-characters`: full character production, by Meng To (MIT). `make-game`
  hands over to it for hero characters.

- `skills/build-exploration-game`: rooms, pursuit and mobile controls.

## 1. Ask one question

Ask the user, and wait for the answer:

> Install make-games for **every project** on this machine, or only for **this repository**?

If you are not inside a git repository, skip the question and install for every project.

## 2. Pick the destination

Use the skills folder of the tool you are running in:

| Tool | Every project | This repository | Docs |
|---|---|---|---|
| Claude Code | `~/.claude/skills/` | `<repo>/.claude/skills/` | [code.claude.com/docs/en/skills](https://code.claude.com/docs/en/skills) |
| Codex CLI | `~/.agents/skills/` | `<repo>/.agents/skills/` | [developers.openai.com/codex/skills](https://developers.openai.com/codex/skills) |
| Cursor | `~/.cursor/skills/` | `<repo>/.cursor/skills/` | [cursor.com/docs/context/skills](https://cursor.com/docs/context/skills) |
| OpenCode | `~/.config/opencode/skills/` | `<repo>/.opencode/skills/` | [opencode.ai/docs/skills](https://opencode.ai/docs/skills) |
| GitHub Copilot CLI | `~/.copilot/skills/` | `<repo>/.github/skills/` | [docs.github.com: create skills](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/create-skills) |
| Gemini CLI | `~/.gemini/skills/` | `<repo>/.gemini/skills/` | [geminicli.com/docs/cli/skills](https://geminicli.com/docs/cli/skills/) |

Notes:

- Older Codex releases read `~/.codex/skills/`; current docs say `~/.agents/skills/`. If the
  user's Codex does not see the skill after a restart, check its docs for the version installed.
- If the repository has a `.rulesync/` folder, install into `<repo>/.rulesync/skills/` instead
  and run the repository's rulesync generate command afterwards, so every tool gets the skill.
- If your tool is not listed or you are unsure where it reads skills from, check its official
  docs, or ask the user. Do not guess a path.

## 3. Copy the skills

```bash
tmp="$(mktemp -d)"
git clone --depth 1 https://github.com/rwxce/make-games-ai.git "$tmp/make-games-ai"
mkdir -p "<destination>"
cp -R "$tmp/make-games-ai/skills/make-game" "$tmp/make-games-ai/skills/rig-modular-characters" "$tmp/make-games-ai/skills/build-exploration-game" "<destination>/"
rm -rf "$tmp"
```

- If `<destination>/make-game` or `<destination>/build-exploration-game` or `<destination>/rig-modular-characters` already exists, ask
  before replacing it, because it is an update.
- Copy only those three folders. Do not copy the rest of this repository (the demo, the site,
  the tests) into the user's project.

## 4. Check it

- `<destination>/make-game/SKILL.md` exists and starts with a `---` frontmatter block whose
  `name` is `make-game`.
- `<destination>/make-game/template/package.json` and `<destination>/make-game/kit/scale-fit.js`
  exist.
- `<destination>/rig-modular-characters/SKILL.md` exists.

- `<destination>/build-exploration-game/SKILL.md` exists.

## 5. Check the requirements (do not install anything system-wide without asking)

Building a game needs:

- **Node.js 22 or newer**: run `node --version`.
- **pnpm** (npm also works): run `pnpm --version`.
- **Playwright's Chromium**, about 150 MB, downloaded once, the first time a game is
  playtested (`npx playwright install chromium`). Nothing to do now.

If Node is missing or older than 22, tell the user and point them to
[nodejs.org](https://nodejs.org/). Do not install it yourself unless they ask.

## 6. Tell the user

Reply in the user's language, in two lines:

- where you installed it;
- how to start: ask for a game, for example "Make me a rally game round an island", in a new
  session (new skills may only appear after the tool restarts or a new session starts).

Do not start a game yourself unless the user asks. Do not set up the optional servers below
unless the user asks for them.

---

## Optional: MCP servers

The skill works without any of these. Set one up only when the user asks for it, or when the
skill offers it and the user says yes. Each one runs code on the user's machine: **tell the
user the warning first and continue only with their OK.**

How each tool adds an MCP server (stdio):

| Tool | How | Docs |
|---|---|---|
| Claude Code | `claude mcp add <name> -- <command> <args…>` | [code.claude.com/docs/en/mcp](https://code.claude.com/docs/en/mcp) |
| Codex CLI | `codex mcp add <name> -- <command> <args…>`, or `[mcp_servers.<name>]` in `~/.codex/config.toml` | [developers.openai.com/codex/mcp](https://developers.openai.com/codex/mcp) |
| Cursor | an `mcpServers` entry in `~/.cursor/mcp.json` or `<repo>/.cursor/mcp.json` | [cursor.com/docs/context/mcp](https://cursor.com/docs/context/mcp) |
| OpenCode | `opencode mcp add <name> -- <command> <args…>` (add `--global` for every project) | [opencode.ai/docs/mcp-servers](https://opencode.ai/docs/mcp-servers) |

For any other tool, use its official MCP docs. A JSON `mcpServers` entry looks like
`{"mcpServers": {"<name>": {"command": "<command>", "args": ["<arg>", "…"]}}}`.

### Blender MCP (models no art pack has)

> **Warning, from Blender:** the MCP server executes AI-generated code in Blender without any
> guards to protect your data from removal or being sent to a remote location. Use a virtual
> machine, or a computer without access to sensitive information.

1. Blender 5.1 or newer, with the Blender MCP add-on from the Blender Lab extensions repository:
   see [blender.org/lab/mcp-server](https://www.blender.org/lab/mcp-server/).
2. The server, from Blender's [Setup wiki](https://projects.blender.org/lab/blender_mcp/wiki/Setup):
   clone `https://projects.blender.org/lab/blender_mcp.git` (for example into `~/blender_mcp`)
   and run it with [uv](https://docs.astral.sh/uv/). The command is
   `uv --directory <full path>/blender_mcp/mcp run blender-mcp`. For example:
   - Claude Code: `claude mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`
   - Codex CLI: `codex mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`
   - OpenCode: `opencode mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`
   - Cursor: `{"mcpServers": {"blender": {"command": "uv", "args": ["--directory", "/Users/<you>/blender_mcp/mcp", "run", "blender-mcp"]}}}`
     (write the full path; some tools do not expand `$HOME` in JSON).
3. The Claude desktop app has its own Blender connector instead:
   [Anthropic's tutorial](https://academy.claude.com/tutorials/using-the-blender-connector-in-claude).
4. Do not install the `blender-mcp` package from PyPI: it is an unrelated community project, not
   Blender's server.

The skill's `blender-mcp.md` covers checking the connection and making game-ready models.

### godot-mcp (only for the Godot route)

> **Warning:** [godot-mcp](https://github.com/Coding-Solo/godot-mcp) is a community project
> (MIT), not by the Godot project, and not tested by make-games. It runs GDScript and accepts
> absolute paths, so it can reach files outside the game folder. The headless playtests in
> `godot.md` work without it.

Pin the version: the command is `npx @coding-solo/godot-mcp@0.1.1`. For example
`claude mcp add godot -- npx @coding-solo/godot-mcp@0.1.1`, `codex mcp add godot -- npx @coding-solo/godot-mcp@0.1.1`,
`opencode mcp add godot -- npx @coding-solo/godot-mcp@0.1.1`, or in Cursor
`{"mcpServers": {"godot": {"command": "npx", "args": ["@coding-solo/godot-mcp@0.1.1"]}}}`.
Set `GODOT_PATH` in the server's environment if Godot is not on the `PATH`.

### Unreal Engine MCP (only for the Unreal route)

Unreal's own MCP server runs inside the editor (HTTP, `http://127.0.0.1:8000/mcp`, experimental).
The skill's `unreal.md` has the steps: the editor command
`ModelContextProtocol.GenerateClientConfig` writes the config for `ClaudeCode`, `Cursor`,
`VSCode`, `Gemini` or `Codex`. Epic's companion skills ship as a Claude Code plugin; other
agents can use the MCP server directly.
