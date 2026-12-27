// Offline entry point. Input is a caller-prepared JSON document.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { adaptHbr2Play, saveHbr2Report } from './adapters/hbr2-replay.mjs';

const [inputFile, outputDirectory, extractorFile] = process.argv.slice(2);
if (!inputFile || !outputDirectory) {
  console.error('Uso: node analyze.mjs entrada.json diretorio-local [extrator.mjs]');
  process.exitCode = 1;
} else {
  const input = JSON.parse(await fs.readFile(inputFile, 'utf8'));
  const extractor = extractorFile ?
    (await import(pathToFileURL(path.resolve(extractorFile)).href)).extractTechniqueEvents : null;
  if (extractorFile && typeof extractor !== 'function') throw new Error('Extrator indisponível');
  const adapted = adaptHbr2Play({ ...input, extractor });
  const record = await saveHbr2Report(outputDirectory, {
    adapted, reviews: input.reviews || [], decision: input.decision
  });
  console.log(JSON.stringify({ ok: true, reportId: record.id }));
}
