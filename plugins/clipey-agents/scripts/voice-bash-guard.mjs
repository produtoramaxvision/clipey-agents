#!/usr/bin/env node
// PreToolUse hook (hooks/hooks.json). The clipey-voice agent has Bash for one command only, the
// synthesis script, and Write for one file only, the arguments of that command (voice*.json) outside
// this plugin. Every other caller is left to the normal permission flow.
//
// The accepted form is exact: node <this plugin>/scripts/clipey-synthesize.mjs --args <file>
// --out <folder>. Anything that a shell could read as a second command is refused.
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isMain } from "./clipey-mcp.mjs";

export const VOICE_AGENT = "clipey-agents:clipey-voice";
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "clipey-synthesize.mjs");
const WRITERS = ["Write", "Edit", "MultiEdit", "NotebookEdit"];

// A word is single-quoted, double-quoted without expansion, or plain. In double quotes a
// backslash is kept (Windows paths), but not one that would escape the closing quote.
const WORD = String.raw`(?:'[^'\r\n]*'|"(?:[^"$\x60\r\n\\]|\\(?![\\"$\x60\r\n]))*"|[A-Za-z0-9_./:@+=,-]+)`;
const FORM = new RegExp(String.raw`^ *node +(${WORD}) +--args +(${WORD}) +--out +(${WORD}) *$`);

const unquote = (word) => (/^['"]/.test(word) ? word.slice(1, -1) : word);

// \\server\share, \\?\ and \\.\: Windows signs in to the server as soon as such a path is touched.
const isNetworkPath = (value) => /^[\\/]{2}/.test(value);

function samePath(given, expected, platform) {
	// A backslash separates folders on Windows only; elsewhere it is a letter of the name.
	const spell = (value) =>
		platform === "win32" ? value.replace(/\\/g, "/").replace(/^\/([A-Za-z])\//, "$1:/") : value;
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
	if (match === null) return false;
	const [given, args, out] = match.slice(1).map(unquote);
	// Before any look at the disk: resolving a network path is already a connection.
	if ([given, args, out].some(isNetworkPath)) return false;
	return samePath(given, script, platform);
}

/** The real path of a file that may not exist yet: its nearest existing folder is resolved. */
function realTarget(file) {
	const rest = [];
	for (let at = path.resolve(file); ; at = path.dirname(at)) {
		try {
			return path.join(realpathSync(at), ...rest);
		} catch (error) {
			// A link to nowhere exists but has no real path: what it would create is unknown.
			if (error.code !== "ENOENT" || lstatSync(at, { throwIfNoEntry: false })) throw error;
			if (path.dirname(at) === at) throw error;
			rest.unshift(path.basename(at));
		}
	}
}

/** Whether the voice agent may write this file: the arguments of a narration, outside the plugin. */
export function isArgumentsFile(file, script = SCRIPT) {
	if (typeof file !== "string" || !path.isAbsolute(file) || isNetworkPath(file)) return false;
	try {
		const target = realTarget(file);
		if (!/^voice[A-Za-z0-9_-]*\.json$/i.test(path.basename(target))) return false;
		const plugin = realpathSync(path.dirname(path.dirname(script)));
		const inside = path.relative(plugin, target);
		return inside === ".." || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside);
	} catch {
		return false;
	}
}

const deny = (permissionDecisionReason) => ({
	hookSpecificOutput: {
		hookEventName: "PreToolUse",
		permissionDecision: "deny",
		permissionDecisionReason,
	},
});

/** @param {{agent_type?: string, tool_name?: string, tool_input?: {command?: string, file_path?: string, notebook_path?: string}}} input */
export function decide(input, script = SCRIPT) {
	if (input?.agent_type !== VOICE_AGENT) return null;
	const given = input.tool_input;
	if (input.tool_name === "Bash") {
		if (isSynthesisCommand(String(given?.command ?? ""), script)) return null;
		return deny(
			`The ${VOICE_AGENT} agent may only run: node "${script}" --args "<file>" --out "<folder>" (one command, no chaining, substitution or redirection, and no network path: use a folder of this computer).`,
		);
	}
	if (WRITERS.includes(input.tool_name)) {
		if (isArgumentsFile(given?.file_path ?? given?.notebook_path, script)) return null;
		return deny(
			`The ${VOICE_AGENT} agent may only write the arguments of a narration: a file named voice.json (or voice-<name>.json), by its full path, in a folder of this computer outside the plugin.`,
		);
	}
	return null;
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
