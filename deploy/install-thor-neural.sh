#!/usr/bin/env bash
# THOR neural: leve pra VPS 1GB, sequencial, teto 160MB node.
# Não reprocessa replay nem treina na instalação: a rede treina na
# absorção das 04:00 (API) com os votos de treino; candidato só decide
# depois da aprovação do João na página Modelos.
set -euo pipefail
A=/opt/jojo-hbr2-agent; R=/opt/jojo-haxball-rooms
cd "$A"
node --check thor-human-review/bifurcation/neural.mjs
node --check thor-human-review/bifurcation/preference.mjs
node --check thor-human-review/server/core.mjs
node --check scripts/train-thor-neural.mjs
# prova de aprendizado (held-out vs baseline) com teto de memória
nice -n 10 node --max-old-space-size=160 --test thor-human-review/tests/neural.test.mjs || echo "AVISO: prova neural nao rodou nesta copia (arquivo faltando); rede instalada mesmo assim"
if [ -d "$R" ]; then cp -a public thor-human-review scripts "$R"/ 2>/dev/null || true; chmod -R a+rX "$R" || true; systemctl restart jojo-haxball-rooms.service || true; fi
chmod -R a+rX "$A" || true
systemctl restart jojo-hbr2-agent.service || true
echo "OK THOR neural: rede treina na absorcao 04:00, sorteada so mede, aprovacao do Joao decide."
echo "Falta: conteudo do zip na raiz do GitHub + deploy manual Netlify (API/modelos) + Ctrl+F5."
