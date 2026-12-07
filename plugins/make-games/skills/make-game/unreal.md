# The Unreal route

Unreal Engine is free on Windows and macOS. It suits a full 3D game with a ready-made genre template; it does not run in the browser, so the web playtest and clip kit do not apply. The method stays the same: grey boxes, fun, then art.

Sources: [Epic's Claude Code plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin) and [Unreal MCP docs](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor).

## Setup

1. Install the **Epic Games Launcher**, then the newest **Unreal Engine 5**.
2. New project → **Games → First Person** → **Arena Shooter** variant. Guns and enemies already work.
3. In the editor, enable the **ModelContextProtocol** and **AllToolsets** plugins (Edit → Plugins), restart.
4. Start the server from the editor console: `ModelContextProtocol.StartServer` (default port 8000, path `/mcp`), then generate the client config with `ModelContextProtocol.GenerateClientConfig ClaudeCode`.
5. In Claude Code, opened in the project folder:
   ```
   /plugin install unreal-engine-skills-for-claude-code@claude-plugins-official
   ```
   If the official marketplace is missing: `/plugin marketplace add anthropics/claude-plugins-official`.
6. Check with `/mcp` (look for `unreal-mcp`), then: "List all actors in the current level".

## Working

- **Grey boxes**: "Build a street with two rooms and a light that turns on when I walk in." Keep it to engine primitives until it is fun.
- **Art**: Kenney and Quaternius packs (see `assets.md` for licenses), or Fab packs. Import, then ask: "make every model fit next to my player"; packs come in different scales.
- **Missing pieces**: Blender MCP (`blender-mcp.md`), exported as FBX or glTF.
- **Testing**: the plugin exposes Unreal's automation testing toolset; ask Claude to write and run an automation test for each rule, the Unreal counterpart of the web playtest.
