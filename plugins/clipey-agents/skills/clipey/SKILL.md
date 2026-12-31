---
name: clipey
description: 'Use for any work with Clipey, the screen recorder and video editor: install and connect it; record the screen, a window, microphone or webcam; make a demo video; edit the timeline (cut, trim, silences, speed, zoom, layout, blur, text); captions, subtitles and transcript; clips from long recordings (Auto Clip, shorts, best moments); export to MP4, GIF or audio; publish on YouTube, Instagram, Facebook, TikTok or LinkedIn, or schedule on YouTube, Instagram, Facebook or LinkedIn; publish kits; colour grading and LUTs; transitions; motion graphics and brand kit; draw on screen; voiceover and dubbing; style presets and custom effects; phone companion; account, balance and paid studio features; errors. Also relevant for "gravar a tela", "vídeo de demonstração", "cortar", "remover silêncios", "legendar", "clipagem", "melhores momentos", "exportar", "publicar", "agendar", "correção de cor", "transição", "narração", "dublagem", "meu saldo" and "o Clipey deu erro".'
---

# Clipey

This skill holds no instructions of its own: the guides come from the `guides` server, and the work is done with the tools of the local `clipey` server.

Call `list_guides`, open the guide that fits the request with `get_guide`, then follow it with the local `clipey` tools.

The narration script is `${CLAUDE_PLUGIN_ROOT}/scripts/clipey-synthesize.mjs`. If that path still shows a variable, the script is `scripts/clipey-synthesize.mjs` in this plugin, two folders above the folder of this file.

## When something does not work

- No login: if `guides` asks for a sign-in, tell the user to sign in to `guides` with `/mcp` in Claude Code, or with `codex mcp login guides` in Codex.
- No right: if `guides` answers that the account has no right to the guides, say so once, pass on what it answered, and offer to go on with the local tools, which are free.
- No answer: if `guides` does not answer or fails, say so once and offer to go on with the local tools, which are free.
- App missing: if there are no `clipey` tools, say that Clipey is missing or not connected, point to https://clipey.com.br/download/ and to **Enable MCP server** in Clipey, and in Codex to `codex mcp add clipey -- "<executable>" mcp`.

Never ask for a token, a password or a code in the chat: the sign-in happens in the browser.
