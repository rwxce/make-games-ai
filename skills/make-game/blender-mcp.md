# Missing models: Blender MCP

When no pack has the piece (a corner store with a red sign, the user's mascot), you can model it in Blender through Blender's official MCP server, then export a `.glb` for the game.

Source: [blender.org/lab/mcp-server](https://www.blender.org/lab/mcp-server/) and [projects.blender.org/lab/blender_mcp](https://projects.blender.org/lab/blender_mcp).

## Security first

The MCP server runs AI-written Python inside Blender **with no guards**: it can delete files or send data anywhere Blender can reach. Blender recommends a virtual machine or a computer without sensitive files. Tell the user this before setup, and only continue with their OK.

## Setup

1. **Blender 5.1 or newer** (free, [blender.org/download](https://www.blender.org/download/)).
2. **The add-on**: drag the "Drag and Drop into Blender" link from the MCP server page into Blender **twice**: the first drop adds the Blender Lab extensions repository, the second installs the add-on. Enable it.
3. **Connect your agent**. The server works with any MCP client. Following the [setup wiki](https://projects.blender.org/lab/blender_mcp/wiki/Setup), clone `https://projects.blender.org/lab/blender_mcp.git` and run it with [uv](https://docs.astral.sh/uv/): the command is `uv --directory <full path>/blender_mcp/mcp run blender-mcp`. Add it the way your tool adds MCP servers:
   - Claude Code: `claude mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`, then check it with `/mcp`.
   - Codex CLI: `codex mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`.
   - OpenCode: `opencode mcp add blender -- uv --directory "$HOME/blender_mcp/mcp" run blender-mcp`.
   - Cursor and other JSON configs: `{"mcpServers": {"blender": {"command": "uv", "args": ["--directory", "/full/path/blender_mcp/mcp", "run", "blender-mcp"]}}}`.
   - Claude desktop app: its Blender connector, following [Anthropic's tutorial](https://academy.claude.com/tutorials/using-the-blender-connector-in-claude).

   Do not use the `blender-mcp` package on PyPI: it is an unrelated community project. [`INSTALL.md`](https://github.com/rwxce/make-games-ai/blob/main/INSTALL.md) links each tool's MCP docs.
4. Keep Blender open with the add-on running while you work.

If a tool call fails with `Cannot connect to Blender at localhost:9876`, the MCP server is installed but Blender is not listening: open Blender, enable the add-on and start its server, then retry. Check with a read-only call (the objects summary) before asking for any modelling.

## Making a game-ready model

- Ask for **blocky, low-poly** shapes that match the art pack's style: "a blocky corner store with a red sign, flat colours, under 2,000 triangles".
- Real-world size in metres, origin at the base, facing −Z (Three.js forward), applied transforms.
- One material per colour; no procedural textures (they do not export to glTF).
- Export as glTF Binary (`.glb`) into the game's `public/models/`, then fit it with `kit/scale-fit.js` like any pack model.
- Inspect before trusting: take a viewport screenshot through the MCP tools and show it to the user.
