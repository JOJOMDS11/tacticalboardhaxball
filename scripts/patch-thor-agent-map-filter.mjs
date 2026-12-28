#!/usr/bin/env node
// Patch in-place do worker da VPS (hbr2-tactical-agent.mjs / fila.js), cujo
// código não vive neste repo. O filtro antigo comparava o nome do mapa de
// forma estrita e rejeitava "Futsal x3  by Bazinga" (espaço duplo, sem
// "from HaxMaps") com nome_nao_e_bazinga_x3. Este patch injeta o filtro
// normalizado e troca os predicados conhecidos; se não reconhecer nenhum,
// NÃO altera nada e sai com erro mostrando o contexto pra conferência.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const HELPER = `
// [thor-map-filter v3] aceita por física/dimensões (jogadores 3x3 são
// conferidos à parte); nome sozinho nunca aceita nem rejeita.
function __thorNear(v,e,t=0.011){return Number.isFinite(Number(v))&&Math.abs(Number(v)-e)<=t}
function __thorIsBazingaX3Map(input){
  const s=input&&typeof input==='object'?(input.stadiumSummary||input.stadium||input):null;
  if(!s)return false;
  if(!__thorNear(s.width,620,0.01)||!__thorNear(s.height,270,0.01))return false;
  const bgW=s.bgWidth??s.bg?.width,bgH=s.bgHeight??s.bg?.height;
  if(bgW!=null&&!__thorNear(bgW,550,0.01))return false;
  if(bgH!=null&&!__thorNear(bgH,240,0.01))return false;
  if(s.physicsSha256==='338a4bc34556e110869c5dd35c33157e7ac39c6988a73924a75eb849b9351532')return true;
  const bp=s.ballPhysics||{},pp=s.playerPhysics||{};
  const checks=[[s.ballRadius??bp.radius,6.25],[s.ballBcoef??bp.bCoef,0.4],
    [s.ballDamping??bp.damping,0.99],[s.ballInvMass??bp.invMass,1.5],
    [s.playerRadius??pp.radius,15],[s.playerBcoef??pp.bCoef,0],
    [s.playerAccel??pp.acceleration,0.11],
    [s.playerKickingAccel??pp.kickingAcceleration,0.083],
    [s.playerKickStrength??pp.kickStrength,5]].filter(([v])=>v!=null);
  return checks.length>=3&&checks.every(([v,e])=>__thorNear(v,e,0.0011));
}
function __thorQueuePriority(item){const t=[item?.source,item?.collectionSource,item?.path,item?.file,item?.name,item?.filename,item?.id].filter(Boolean).join(' ');return item?.curated===true||item?.priority==='curated'||/(ingest-rar|curad|replays-103)/i.test(t)?0:1}
function __thorCompareQueue(a,b){const p=__thorQueuePriority(a)-__thorQueuePriority(b);if(p)return p;const ta=Date.parse(a?.queuedAt||a?.createdAt||a?.enqueuedAt||'')||a?.mtimeMs||0;const tb=Date.parse(b?.queuedAt||b?.createdAt||b?.enqueuedAt||'')||b?.mtimeMs||0;return ta-tb}
`;
const MAP_STRING = String.raw`['"\`](?:[^'"\`]*?(?:futsal|bazinga)[^'"\`]*?)['"\`]`;
const EXPR = String.raw`[A-Za-z_$][\w$]*(?:\s*(?:\.|\?\.)\s*[A-Za-z_$][\w$]*|\s*\[[^\]]+\])*`;

export function patchAgentSource(source) {
  if (source.includes('__thorIsBazingaX3Map')) return { source, changes: 0, already: true };
  let out = source;
  let changes = 0;
  const sub = (re, fn) => { out = out.replace(re, (...args) => { changes++; return fn(...args); }); };
  // match.stadium.name / stadiumSummary.name -> objeto com física/dimensões
  const parentOf = expr => expr.trim().replace(/\s*(?:\.|\?\.)\s*name$/, '');

  // expr === 'Futsal x3 ...' / !== / == / != (e invertido)
  sub(new RegExp(`(${EXPR})\\s*(===|!==|==|!=)\\s*${MAP_STRING}`, 'gi'),
    (_m, expr, op) => `${op.includes('!') ? '!' : ''}__thorIsBazingaX3Map(${parentOf(expr)})`);
  sub(new RegExp(`${MAP_STRING}\\s*(===|!==|==|!=)\\s*(${EXPR})`, 'gi'),
    (_m, op, expr) => `${op.includes('!') ? '!' : ''}__thorIsBazingaX3Map(${parentOf(expr)})`);
  // expr.includes('Futsal x3 ...') / .startsWith(...)
  sub(new RegExp(`(${EXPR})\\s*\\.\\s*(?:includes|startsWith)\\s*\\(\\s*${MAP_STRING}\\s*\\)`, 'gi'),
    (_m, expr) => `__thorIsBazingaX3Map(${parentOf(expr)})`);
  // /futsal...bazinga.../.test(expr) e regex.test(expr) com literal no código
  sub(new RegExp(String.raw`/(?:[^/\n]*(?:futsal|bazinga)[^/\n]*)/[a-z]*\s*\.\s*test\s*\(\s*(${EXPR})\s*\)`, 'gi'),
    (_m, expr) => `__thorIsBazingaX3Map(${parentOf(expr)})`);
  // ehX3/isBazingaX3 definidos com regex estrita: troca o corpo inteiro
  sub(/(?:const|let|var)\s+(ehX3|isBazingaX3\w*|isX3\w*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{[^}]*\};?/g,
    (_m, name) => `const ${name} = __thorIsBazingaX3Map;`);
  // Fila: sort por data vira curados primeiro, depois a ordem original.
  sub(/\.sort\(\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*\)\s*=>\s*([^)]*?(?:queuedAt|createdAt|enqueuedAt|mtime)[^)]*?)\)/g,
    (_m, a, b, body) => `.sort((${a}, ${b}) => __thorCompareQueue(${a}, ${b}) || (${body}))`);

  if (!changes) return { source, changes: 0, already: false };
  // Injeda o helper depois dos imports (ou no topo).
  const importEnd = [...out.matchAll(/^import[^\n]*\n/gm)].pop();
  const at = importEnd ? importEnd.index + importEnd[0].length : 0;
  out = out.slice(0, at) + HELPER + out.slice(at);
  return { source: out, changes, already: false };
}

function contextLines(source) {
  return source.split('\n')
    .map((line, i) => [i + 1, line])
    .filter(([, line]) => /nome_nao_e_bazinga|futsal|bazinga/i.test(line))
    .slice(0, 20)
    .map(([n, line]) => n + ': ' + line.trim().slice(0, 200));
}

function main() {
  const targets = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const files = targets.length ? targets : [
    '/opt/jojo-hbr2-agent/worker/hbr2-tactical-agent.mjs',
    '/opt/robo-replays/fila.js',
    '/opt/robo-replays/extrair.js',
  ];
  let patched = 0, failed = 0;
  for (const file of files) {
    if (!fs.existsSync(file)) { console.log('ausente (pulado):', file); continue; }
    const source = fs.readFileSync(file, 'utf8');
    const result = patchAgentSource(source);
    if (result.already) { console.log('já corrigido:', file); patched++; continue; }
    if (!result.changes) {
      failed++;
      console.error('NÃO reconheci o filtro em', file, '— nada foi alterado. Contexto:');
      for (const line of contextLines(source)) console.error(' ', line);
      continue;
    }
    const backup = file + '.bak-map-filter-' + new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(file, backup);
    const tmp = file + '.tmp-map-filter';
    fs.writeFileSync(tmp, result.source);
    fs.renameSync(tmp, file);
    console.log('corrigido:', file, '(' + result.changes + ' troca(s), backup em ' + path.basename(backup) + ')');
    patched++;
  }
  if (failed && !patched) process.exit(1);
  if (failed) console.error('ATENÇÃO:', failed, 'arquivo(s) sem patch reconhecido — conferir contexto acima.');
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
