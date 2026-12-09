# The Unreal route

Unreal Engine is free on Windows and macOS. It suits a full 3D game with a ready-made genre template; it does not run in the browser, so the web playtest and clip kit do not apply. The method stays the same: grey boxes, fun, then art.

Sources: [Unreal MCP docs](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor) and [Epic's skills plugin for Claude Code](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin) (MIT).

The MCP server is built into the editor and works with any MCP client. Epic's companion skills are packaged as a **Claude Code plugin**; other agents use the MCP server directly, and can copy the plugin's three skill folders (`skills/unreal-mcp`, `skills/create-toolset`, `skills/unreal-skill`, plain `SKILL.md` folders) into their own skills folder. The plugin's SessionStart hook is Claude Code only.

## Setup

1. Install the **Epic Games Launcher**, then the newest **Unreal Engine 5**.
2. New project → **Games → First Person** → **Arena Shooter** variant. Guns and enemies already work.
3. In the editor, enable the **ModelContextProtocol** and **AllToolsets** plugins (Edit → Plugins), restart.
4. Start the server from the editor console: `ModelContextProtocol.StartServer` (HTTP, default `http://127.0.0.1:8000/mcp`; the feature is experimental), then generate the client config for your tool: `ModelContextProtocol.GenerateClientConfig <Client>`, where `<Client>` is `ClaudeCode`, `Cursor`, `VSCode`, `Gemini`, `Codex` or `All`. It will not overwrite an existing `.codex/config.toml`; for Codex, add the server there by hand if the file exists.
5. Claude Code only, opened in the project folder, add Epic's skills:
   ```
   /plugin install unreal-engine-skills-for-claude-code@claude-plugins-official
   ```
   If the official marketplace is missing: `/plugin marketplace add anthropics/claude-plugins-official`.
   Other agents: skip this step, or copy the three skill folders named above.
6. Check that your tool lists the `unreal-mcp` server (in Claude Code, `/mcp`), then ask: "List all actors in the current level".

## Working

- **Grey boxes**: "Build a street with two rooms and a light that turns on when I walk in." Keep it to engine primitives until it is fun.
- **Art**: Kenney and Quaternius packs (see `assets.md` for licenses), or Fab packs. Import, then ask: "make every model fit next to my player"; packs come in different scales.
- **Missing pieces**: Blender MCP (`blender-mcp.md`), exported as FBX or glTF.
- **Testing**: the MCP server exposes Unreal's automation testing toolset; write and run an automation test for each rule, the Unreal counterpart of the web playtest.
