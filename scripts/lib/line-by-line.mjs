// Runs our TypeScript so that a line of what runs is a line of what we wrote. For a tool
// that says where in the code something is: `node --import ./scripts/lib/line-by-line.mjs`.
//
// tsx, which the other tools run on, puts every file on one line, and V8's profiler counts
// by line. This does what tsx does with the compiler that is here already, a second slower.
//
// It also lets two versions of the engine run in one process: `@/lib/...` is found beside
// the file that asks for it, and not in the folder the process was started in.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const OPTIONS = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, inlineSourceMap: true,
  // As tsconfig.json has it, or the fields of a class would be there before what its
  // constructor is given.
  useDefineForClassFields: false,
};
const isFile = (file) => existsSync(file) && statSync(file).isFile();
// The folder that has the `lib/` this file is in.
const rootOf = (file) => (file.includes(path.sep + 'lib' + path.sep) ? file.slice(0, file.lastIndexOf(path.sep + 'lib' + path.sep)) : process.cwd());

process.setSourceMapsEnabled(true);
registerHooks({
  resolve(name, context, next) {
    const from = context.parentURL?.startsWith('file:') ? fileURLToPath(context.parentURL) : undefined;
    const ours = name.startsWith('@/') ? path.resolve(from ? rootOf(from) : '.', name.slice(2)) : from && name.startsWith('.') ? path.resolve(path.dirname(from), name) : undefined;
    const file = ours && ['', '.ts', '.tsx', '/index.ts'].map((end) => ours + end).find(isFile);
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, context);
  },
  load(url, context, next) {
    if (!/^file:.*\.tsx?$/.test(url)) return next(url, context);
    const fileName = fileURLToPath(url);
    return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileName, 'utf8'), { fileName, compilerOptions: OPTIONS }).outputText };
  },
});
