#!/usr/bin/env node
// PreToolUse hook (hooks/hooks.json). The clipey-voice agent has Bash for one command only, the
// synthesis script. Every other caller is left to the normal permission flow.
//
// The accepted form is exact: node <this plugin>/scripts/clipey-synthesize.mjs --args <file>
// --out <folder>. Anything that a shell could read as a second command is refused.
import { realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isMain } from "./clipey-mcp.mjs";

export const VOICE_AGENT = "clipey-agents:clipey-voice";
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "clipey-synthesize.mjs");

// A word is single-quoted, double-quoted without expansion, or plain. In double quotes a
// backslash is kept (Windows paths), but not one that would escape the closing quote.
const WORD = String.raw`(?:'[^'\r\n]*'|"(?:[^"$\x60\r\n\\]|\\(?![\\"$\x60\r\n]))*"|[A-Za-z0-9_./:@+=,-]+)`;
const FORM = new RegExp(String.raw`^ *node +(${WORD}) +--args +(${WORD}) +--out +(${WORD}) *$`);

const unquote = (word) => (/^['"]/.test(word) ? word.slice(1, -1) : word);

function samePath(given, expected, platform) {
	const spell = (value) => {
		const text = value.replace(/\\/g, "/");
		return platform === "win32" ? text.replace(/^\/([A-Za-z])\//, "$1:/") : text;
	};
	const normalize = (value) => {
		const text = path.posix.normalize(value);
		return platform === "win32" ? text.toLowerCase() : text;
	};
	if (normalize(spell(given)) === normalize(spell(expected))) return true;
	// ${CLAUDE_PLUGIN_ROOT} may go through a symlink or junction, which this module's own path
	// does not: compare the files themselves. A relative path names a file of the caller's folder.
	if (!path.isAbsolute(spell(given))) return false;
	try {
		return (
			normalize(spell(realpathSync(spell(given)))) ===
			normalize(spell(realpathSync(spell(expected))))
		);
	} catch {
		return false;
	}
}

/** @param {string} command */
export function isSynthesisCommand(command, script = SCRIPT, platform = process.platform) {
	// The whole string must be one line with nothing before or after the form.
	if (/[\r\n]/.test(command)) return false;
	const match = FORM.exec(command);
	return match !== null && samePath(unquote(match[1]), script, platform);
}

/** @param {{agent_type?: string, tool_name?: string, tool_input?: {command?: string}}} input */
export function decide(input, script = SCRIPT) {
	if (input?.agent_type !== VOICE_AGENT || input.tool_name !== "Bash") return null;
	if (isSynthesisCommand(String(input.tool_input?.command ?? ""), script)) return null;
	return {
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "deny",
			permissionDecisionReason: `The ${VOICE_AGENT} agent may only run: node "${script}" --args "<file>" --out "<folder>" (one command, no chaining, substitution or redirection).`,
		},
	};
}

async function main() {
	let raw = "";
	for await (const chunk of process.stdin) raw += chunk;
	let input;
	try {
		input = JSON.parse(raw);
	} catch (error) {
		// Without the input the caller is unknown, so no decision is taken for anyone.
		process.stderr.write(`voice-bash-guard: unreadable hook input: ${error.message}\n`);
		process.exit(1);
	}
	const decision = decide(input);
	if (decision) process.stdout.write(`${JSON.stringify(decision)}\n`);
}

if (isMain(import.meta.url)) {
	await main();
}
