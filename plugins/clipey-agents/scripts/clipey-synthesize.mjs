#!/usr/bin/env node
// Voice synthesis to a file. The synthesizeVoice tool answers with the audio as base64, which an
// agent cannot turn into a file from a tool result. This runs `<Clipey> tool synthesizeVoice`,
// decodes the answer and writes the audio where importMedia can read it.
//
//   node clipey-synthesize.mjs --args voice.json --out <folder>
//
// `clipey tool` does not look at the "Enable MCP server" switch, so this script first asks the MCP
// server for whoami and stops when that is refused. It bills the user's voice provider: run it
// only after the user asked for this narration.
//
// Paid audio is never dropped: the answer goes to a file as it arrives, and that file is deleted
// only after the audio is saved. When --out cannot be written, the audio goes to a fallback folder.
import { spawn } from "node:child_process";
import {
	closeSync,
	mkdirSync,
	openSync,
	readFileSync,
	statSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { findClipeyExecutable, isMain } from "./clipey-mcp.mjs";

const EXTENSIONS = { "audio/mpeg": ".mp3", "audio/wav": ".wav" };
const HANDSHAKE_TIMEOUT_MS = 30_000;
// Below the 10 minutes a shell tool can be given, so that this script ends first and can report.
const SYNTHESIS_TIMEOUT_MS = 9 * 60_000;

/** Fails unless the MCP server answers whoami, which it refuses when the user's switch is off. */
export function assertMcpAccess([command, ...prefix], timeoutMs = HANDSHAKE_TIMEOUT_MS) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, [...prefix, "mcp"], {
			stdio: ["pipe", "pipe", "ignore"],
			windowsHide: true,
		});
		let buffer = "";
		const finish = (error) => {
			clearTimeout(timer);
			child.kill();
			error ? reject(error) : resolve();
		};
		const timer = setTimeout(
			() => finish(new Error("the Clipey MCP server did not answer")),
			timeoutMs,
		);
		const send = (message) =>
			child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
		child.on("error", (error) => finish(error));
		child.on("exit", () => finish(new Error("the Clipey MCP server stopped before answering")));
		child.stdin.on("error", () => {
			// The exit of the child reports the failure.
		});
		child.stdout.on("data", (chunk) => {
			buffer += chunk;
			const lines = buffer.split("\n");
			buffer = lines.pop();
			for (const line of lines) {
				let message;
				try {
					message = JSON.parse(line);
				} catch {
					continue;
				}
				if (message.id === 1) {
					send({ method: "notifications/initialized" });
					send({ id: 2, method: "tools/call", params: { name: "whoami", arguments: {} } });
				} else if (message.id === 2) {
					if (message.result && message.result.isError !== true) finish();
					else {
						finish(
							new Error(
								`agent access is not available: ${message.result?.content?.[0]?.text ?? message.error?.message}. Ask the user to turn on Enable MCP server in Clipey.`,
							),
						);
					}
				}
			}
		});
		send({
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-03-26",
				capabilities: {},
				clientInfo: { name: "clipey-synthesize", version: "1" },
			},
		});
	});
}

/** The `--json` line of `clipey tool synthesizeVoice`, as audio bytes. Throws on anything else. */
export function decodeSynthesis(stdout) {
	const line = stdout
		.split("\n")
		.reverse()
		.find((entry) => entry.startsWith('{"event":"result"'));
	if (!line) throw new Error("Clipey printed no result line");
	const envelope = JSON.parse(line);
	if (envelope.isError) throw new Error(`synthesizeVoice failed: ${envelope.text}`);
	const payload = JSON.parse(envelope.text);
	const extension = EXTENSIONS[payload.mimeType];
	if (!extension || typeof payload.audioBase64 !== "string") {
		throw new Error(`no audio in the answer: ${envelope.text.slice(0, 200)}`);
	}
	const audio = Buffer.from(payload.audioBase64, "base64");
	if (audio.byteLength === 0 || audio.byteLength !== payload.byteLength) {
		throw new Error(`incomplete audio: ${audio.byteLength} of ${payload.byteLength} bytes`);
	}
	return { audio, extension, mimeType: payload.mimeType };
}

/** Runs the billed call with its output going straight to `spool`. */
function runToFile([command, ...args], spool, timeoutMs) {
	return new Promise((resolve, reject) => {
		const fd = openSync(spool, "wx", 0o600);
		const child = spawn(command, args, { stdio: ["ignore", fd, "inherit"], windowsHide: true });
		closeSync(fd);
		let timedOut = false;
		const timer = setTimeout(() => {
			timedOut = true;
			child.kill();
		}, timeoutMs);
		child.on("error", (error) => {
			clearTimeout(timer);
			reject(error);
		});
		child.on("close", () => {
			clearTimeout(timer);
			resolve(timedOut);
		});
	});
}

/** Fails, before anything is billed, when a file cannot be created in the folder. */
function probeFolder(folder) {
	mkdirSync(folder, { recursive: true });
	const probe = path.join(folder, `.clipey-write-probe-${process.pid}-${Date.now()}`);
	writeFileSync(probe, "", { flag: "wx" });
	unlinkSync(probe);
}

function saveAudio(folders, name, audio) {
	const failures = [];
	for (const folder of folders) {
		const target = path.join(folder, name);
		try {
			mkdirSync(folder, { recursive: true });
			writeFileSync(target, audio, { flag: "wx" });
			return target;
		} catch (error) {
			failures.push(error.message);
		}
	}
	throw new Error(failures.join("; "));
}

const sizeOf = (file) => {
	try {
		return statSync(file).size;
	} catch {
		return 0;
	}
};

/**
 * @param {{ command: string[], argsFile: string, outDir: string, fallbackDirs?: string[],
 *   spoolDir?: string, timeoutMs?: number }} options
 */
export async function synthesize({
	command,
	argsFile,
	outDir,
	fallbackDirs = [tmpdir(), homedir()],
	spoolDir = tmpdir(),
	timeoutMs = SYNTHESIS_TIMEOUT_MS,
}) {
	const file = path.resolve(argsFile);
	JSON.parse(readFileSync(file, "utf8"));
	const folder = path.resolve(outDir);
	probeFolder(folder);
	probeFolder(spoolDir);
	await assertMcpAccess(command);
	const stamp = `${Date.now()}-${process.pid}`;
	const spool = path.join(spoolDir, `clipey-synthesis-${stamp}.json`);
	process.stderr.write(`clipey-synthesize: the answer of the billed call is written to ${spool}\n`);
	const timedOut = await runToFile(
		[...command, "tool", "synthesizeVoice", "--args", `@${file}`, "--json"],
		spool,
		timeoutMs,
	);
	const kept = () =>
		sizeOf(spool) > 0
			? ` The answer is kept in ${spool}: recover it from there.`
			: " Nothing was received.";
	let decoded;
	try {
		decoded = decodeSynthesis(readFileSync(spool, "utf8"));
	} catch (error) {
		const why = timedOut ? "no complete answer within the time limit" : error.message;
		throw new Error(
			`${why}. The call may have been billed: do not repeat it without asking the user.${kept()}`,
		);
	}
	const { audio, extension, mimeType } = decoded;
	let target;
	try {
		target = saveAudio([folder, ...fallbackDirs], `voice-${stamp}${extension}`, audio);
	} catch (error) {
		throw new Error(
			`the audio could not be saved (${error.message}). Do not repeat the call.${kept()}`,
		);
	}
	unlinkSync(spool);
	const fallback = path.dirname(target) !== folder;
	return {
		path: target,
		mimeType,
		byteLength: audio.byteLength,
		...(fallback && {
			warning: `${folder} could not be written: the audio is at this other path. Do not synthesize again.`,
		}),
	};
}

async function main(argv) {
	const value = (flag) => {
		const at = argv.indexOf(flag);
		return at >= 0 ? argv[at + 1] : undefined;
	};
	const argsFile = value("--args");
	const outDir = value("--out");
	if (!argsFile || !outDir)
		throw new Error("usage: clipey-synthesize.mjs --args voice.json --out <folder>");
	const executable = findClipeyExecutable();
	if (!executable) throw new Error("Clipey is not installed, or set CLIPEY_EXECUTABLE");
	console.log(JSON.stringify(await synthesize({ command: [executable], argsFile, outDir })));
}

if (isMain(import.meta.url)) {
	main(process.argv.slice(2)).catch((error) => {
		process.stderr.write(`clipey-synthesize: ${error.message}\n`);
		process.exit(1);
	});
}
