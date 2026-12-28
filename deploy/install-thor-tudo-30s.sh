#!/usr/bin/env bash
# THOR tudo de uma vez (28/12/2026): GK abafa + TheHax filtro Bazinga +
# timer 17:45/18:00 + desafios 3 lances + modelos sem 404 + bifurcacao com
# fim + teto 30s (avaliacao e bifurcacao, sem obrigacao de usar os 30).
# Pre-requisito: conteudo do zip ja subido no GitHub com deploy manual do
# Netlify feito (servidor novo valida janela 30s e troca os lances do dia).
# Aqui na VPS: instala, religa coletor, instala timer e REFAZ hoje os
# desafios, a avaliacao (5) e a bifurcacao (3), em sequencia (VPS fraca).
# Passo que falhar nao bloqueia os outros; RESUMO no fim diz cada um.
# Memoria/cofre/neural intactos. Voto ja confirmado nunca e trocado.
set -uo pipefail
A=/opt/jojo-hbr2-agent
cd "$A" || { echo "RESUMO: FALHOU - sem $A"; exit 1; }
D=$(TZ=America/Sao_Paulo date +%F)
declare -A R
passo() { # nome comando...
  local nome="$1"; shift
  echo "===== $nome ====="
  if "$@"; then R[$nome]="ok"; else R[$nome]="FALHOU (ver acima)"; fi
}

# 1) TheHax: coletor mora em /opt/robo-replays, fora da pasta do agente.
thehax() {
  mkdir -p /opt/robo-replays
  cp -a robo-replays/robo.js robo-replays/filtro-bazinga.js \
        robo-replays/test-filtro-bazinga.js robo-replays/desafio-v13.html \
        /opt/robo-replays/
  chmod -R a+rX /opt/robo-replays
  cd /opt/robo-replays && node --check robo.js && node --check filtro-bazinga.js \
    && node test-filtro-bazinga.js \
    && systemctl enable --now robo-replays.service \
    && sleep 5 && systemctl is-active robo-replays.service
  cd "$A"
}
passo thehax thehax

# 2) Timer 17:45 gera / 18:00 posta (desliga os velhos das 18h).
passo timer1745 bash deploy/install-thor-timer-1745.sh

# Ambiente da API (senha fica no arquivo 600, nunca no log).
set -a; . /etc/default/jojo-thor-daily-challenge; set +a

# 3) Desafios de hoje refeitos: 3 lances em todos, GK novo, uma tentativa.
passo desafios3lances node scripts/thor-schedule.mjs refazer

# 4) Avaliacao de hoje refeita: 5 lances, uma jogada cada, teto 30s.
passo avaliacao30s node --max-old-space-size=192 \
  scripts/thor-avaliacao-regenerate.mjs "$D" --confirm="$D"

# 5) Bifurcacao de hoje refeita: fim de verdade, teto 30s.
passo bifurcacao30s node --max-old-space-size=192 \
  scripts/thor-bifurcation-regenerate.mjs "$D" --confirm="$D"

chmod -R a+rX "$A" 2>/dev/null || true
chmod 600 "$A/thor-schedule.env" 2>/dev/null || true
echo "RESUMO: thehax=${R[thehax]} | timer1745=${R[timer1745]} | desafios3lances=${R[desafios3lances]} | avaliacao30s=${R[avaliacao30s]} | bifurcacao30s=${R[bifurcacao30s]}"
systemctl list-timers --no-pager thor-1745.timer thor-challenges-prepare.timer \
  thor-challenges-post.timer thor-absorption.timer 2>/dev/null | head -8 || true
