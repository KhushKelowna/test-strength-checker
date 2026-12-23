/** Runs proposed tests on the real code and on broken copies of it (REQ-PROVE). */
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { applyMutant, type Mutant } from "../src/lib/mutants.ts";
import { readRun, type TestRun } from "../src/lib/proof.ts";
import type { Target } from "../src/lib/targets.ts";
import { typeErrors, type BuiltFile } from "../src/lib/test-file.ts";
import { ROOT, checkedOut, run } from "./io.ts";

const WORKERS = 4;
const RUN_TIMEOUT_MS = 30_000;

export interface Prover {
  source: (file: string) => Promise<string>;
  existingTests: (file: string) => Promise<string | null>;
  typeCheck: (path: string, built: BuiltFile) => Promise<ReturnType<typeof typeErrors>>;
  onRealCode: (path: string, text: string, times: number) => Promise<TestRun[]>;
  onBrokenCopies: (path: string, text: string, mutants: readonly Mutant[]) => Promise<Map<string, TestRun>>;
}

export async function prover(target: Target): Promise<Prover> {
  const dir = await checkedOut(target);
  // Each worker has its own copy of the code, so two changes are never made at once. They share node_modules.
  const workers = await Promise.all(
    Array.from({ length: WORKERS }, async (_, i) => {
      const copy = join(ROOT, ".cache", "workers", `${target.name}-${i}`);
      await rm(copy, { recursive: true, force: true });
      await mkdir(copy, { recursive: true });
      const skip = ["node_modules", ".git", "reports", ".stryker-tmp"].map((name) => join(dir, name));
      await cp(dir, copy, { recursive: true, filter: (path) => !skip.includes(path) });
      await symlink(join(dir, "node_modules"), join(copy, "node_modules"));
      return copy;
    }),
  );
  const first = workers[0];
  if (!first) throw new Error("No worker");

  async function runTests(worker: string, path: string): Promise<TestRun> {
    const output = join(worker, "checker-run.json");
    await rm(output, { force: true });
    const result = await run(join(worker, "node_modules", ".bin", "vitest"), ["run", path, "--reporter=json", `--outputFile=${output}`], { cwd: worker, timeoutMs: RUN_TIMEOUT_MS });
    if (result.timedOut || !existsSync(output)) {
      return { loadError: result.timedOut ? "timed out" : "the tests did not run", passed: new Set(), failed: new Map() };
    }
    // Folder names differ between machines, and the text goes into the next prompt.
    return readRun(JSON.parse((await readFile(output, "utf8")).replaceAll(worker, ".")));
  }

  return {
    source: (file) => readFile(join(dir, file), "utf8"),
    existingTests: (file) => readFile(join(dir, file.replace(/\.ts$/, ".test.ts")), "utf8").catch(() => null),
    async typeCheck(path, built) {
      await writeFile(join(first, path), built.text);
      const result = await run(join(first, "node_modules", ".bin", "tsc"), ["--noEmit", "--pretty", "false"], { cwd: first });
      await rm(join(first, path));
      return typeErrors(result.stdout, path, built.ranges);
    },
    async onRealCode(path, text, times) {
      await mkdir(dirname(join(first, path)), { recursive: true });
      await writeFile(join(first, path), text);
      const runs: TestRun[] = [];
      for (let i = 0; i < times; i++) runs.push(await runTests(first, path));
      await rm(join(first, path));
      return runs;
    },
    async onBrokenCopies(path, text, mutants) {
      const runs = new Map<string, TestRun>();
      const queue = [...mutants];
      await Promise.all(
        workers.map(async (worker) => {
          await writeFile(join(worker, path), text);
          for (let mutant = queue.shift(); mutant; mutant = queue.shift()) {
            const file = join(worker, mutant.file);
            const original = await readFile(file, "utf8");
            await writeFile(file, applyMutant(original, mutant));
            try {
              runs.set(mutant.id, await runTests(worker, path));
            } finally {
              await writeFile(file, original);
            }
          }
          await rm(join(worker, path));
        }),
      );
      // Workers finish in any order; the record must not depend on it.
      return new Map(mutants.flatMap((m) => (runs.has(m.id) ? [[m.id, runs.get(m.id) as TestRun] as const] : [])));
    },
  };
}
