# Revisão do HTML e auditoria da física pelo HBR2

## Estado atual

O HBR2 atualmente aprende com dados extraídos dos replays. O worker instalado no VPS não está versionado neste repositório e ainda não há evidência de que ele leia automaticamente `public/desafio-v13.html`. Portanto, não se deve afirmar que a IA já revisa o HTML sozinha.

O motor V13 já oferece uma interface de teste isolada, ativada com `?challengeE2E=1`. Ela expõe os parâmetros de física e simulações controladas de condução, passe direcionado, passe com receptor em movimento, interceptação defensiva, movimento seguido de chute e passe durante a corrida. O teste Playwright em `scripts/test-challenge-inline-browser.mjs` usa essa interface.

## Como deve funcionar a revisão automática

1. O HBR2 lê, em modo somente leitura, `public/desafio-v13.html`, `BAZINGA.hbs` e `public/assets/challenge-stadium.json`.
2. Ele extrai a versão/hash do HTML e compara os parâmetros de campo e física com o arquivo Bazinga oficial.
3. Em navegador isolado, executa os testes do motor real do Desafio. Para cada hipótese, registra posição inicial, comando, posição final, posse, trajetória e resultado.
4. A IA gera um relatório com: defeito reproduzível, evidência, severidade, trecho afetado e sugestão de correção. Exemplo: “o passe aponta para a posição inicial do receptor, mas não acompanha a corrida; caso X reproduz o erro”.
5. As sugestões ficam em revisão. Nenhuma alteração de física é aplicada automaticamente; depois da aprovação, o patch precisa passar novamente pelos testes de passe, chute, condução, colisão e gol.

## Regra para a física

A física do Desafio deve continuar sendo a do `BAZINGA.hbs`. Replays servem para aprender padrões de ataque e comportamento, mas não são autoridade para alterar aceleração, damping, raio, colisões ou geometria. Se o simulador parecer “mentiroso”, primeiro é necessário reproduzir a diferença contra o motor Haxball de referência; só então propor uma correção mínima, sem trocar o Bazinga nem alterar o tamanho do campo.

## Proteção incluída neste commit

O gerador não pode carregar um cenário quando o solver não confirmou uma sequência que termina em gol. Nessa situação, a geração é bloqueada e o jogador pode pedir outra tentativa. O teste E2E agora espera o resultado real e falha se o modo infinito apresentar um cenário sem caminho confirmado.
