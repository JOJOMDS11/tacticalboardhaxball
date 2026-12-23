Link: https://haxballboard.netlify.app

🌍 Haxball Tactical Board | Quadro Tático Haxball | Haxball Taktik Tahtası

🎮 Show your moves, dominate the game! / Mostre suas jogadas, domine o jogo! / Hamlelerini göster, oyunu domine et!

Este é um quadro tático gratuito para Haxball, feito para planejar estratégias, jogadas ensaiadas e posicionamentos de times em qualquer modo (2v2, 3v3, 4v4 e mais) /
This is a free tactical board for Haxball, made to plan strategies, set plays, and team positioning in any mode (2v2, 3v3, 4v4 and more) /
Haxball için ücretsiz bir taktik tahtası, stratejiler, hazır oyun planları ve takım pozisyonlarını (2v2, 3v3, 4v4 ve daha fazlası) planlamak için hazırlandı.

✅ Totalmente gratuito / Free to use / Tamamen ücretsiz

⚡ Fácil de usar / Easy to use / Kullanımı kolay

🏆 Mostre e compartilhe suas táticas com amigos / Share your tactics with friends / Taktiklerini arkadaşlarınla paylaş

⌨️ Undo your last move with Ctrl+Z / Desfaça sua última ação com Ctrl+Z / Son hamleni Ctrl+Z ile geri al



## Replays e salas colaborativas

A aba **Replays** abre a área de sala: convites por código/link, participantes, chat e reprodução HBR2 no campo. O layout usa o campo à esquerda e o chat da sala à direita, com controles e linha do tempo integrados.

As salas são atendidas por um serviço Node.js próprio em `server/rooms-server.js`, sem Firebase. O servidor mantém as salas por até 24 horas, persiste os dados em disco, valida tokens de sessão e só aceita desenhos/movimentos de quem é o dono ou recebeu permissão explícita. O dono pode liberar ou retirar a permissão de desenho individualmente. Os cursores dos participantes são enviados em tempo real pelo fluxo SSE.

### Instalação do serviço na VPS

1. Instale Node.js 20 ou superior, Git e Caddy na VPS.
2. Execute `sudo bash deploy/install-rooms-server.sh`. O instalador baixa a branch `feature/hbr2-original-stadium-rendering`, instala o serviço systemd e inicia a API local na porta 3400.
3. Aponte um subdomínio HTTPS para o IP público da VPS e configure o Caddy com `deploy/Caddyfile.rooms.example`, substituindo `rooms.example.com`. O proxy encaminha a API para `127.0.0.1:3400`.
4. Ajuste `ROOMS_ALLOWED_ORIGINS` no serviço systemd com o endereço final do site Netlify e recarregue o serviço.
5. No Netlify, defina `VITE_ROOMS_API_URL=https://rooms.seu-dominio` e faça um novo deploy do site.

Para testar localmente, rode `npm run start:rooms` em um terminal e `npm run dev` em outro, com `VITE_ROOMS_API_URL=http://127.0.0.1:3400`. O serviço não é implantado automaticamente no VPS por um commit do site: o processo de instalação, o DNS e o HTTPS precisam ser aplicados no servidor.

### Correções de fidelidade visual do replay

O campo, os jogadores e a bola usam uma única transformação de coordenadas, com escala uniforme e letterbox; isso mantém os marcadores alinhados com o estádio em quadros largos ou altos e não prende a bola artificialmente dentro da borda. O renderizador respeita as dimensões de mundo do HaxBall e deixa segmentos transparentes invisíveis.

Os dados de jogador preservam o avatar personalizado, o avatar-base, o número e a paleta original do uniforme. Os marcadores são desenhados como discos com faixas de uniforme rotacionadas e identificação central, com nick abaixo; a bola recebe seu próprio disco e raio registrado. Para campos grass/hockey, o fundo e as marcações seguem o tipo real do estádio em vez de substituir a gravação por um campo tático genérico.


O campo grass/hockey usa os tiles oficiais `grasstile.png` e `hockeytile.png` do projeto de estádio utilizado pelo Replay Analyzer, com fallback em canvas caso não carreguem. O fundo padrão usa `#718C5A` para gramado e `#555555` para hóquei.

### Análise avançada de partidas HBR2

- **Conectar tempos da mesma gravação:** quando um único arquivo HBR2 contém períodos gravados como partidas distintas, selecione os dois segmentos. A união respeita a ordem temporal e detecta quando as equipes trocaram de lado (Red ↔ Blue).
- **Estatísticas acumuladas:** placar, posse, chutes ao gol, passes e kicks são somados entre os períodos selecionados. A tabela consolida jogadores pelo nome normalizado e pela equipe lógica, para não duplicar atletas por causa da inversão de cores ou de IDs diferentes entre segmentos.
- **Números por jogador:** gols, assistências e kicks vêm dos contadores por partida; chutes são associados aos eventos de chute ao gol; passes são contados diretamente da lista de passes da partida. O mapa de passes usa a origem e o destino registrados. A identificação de goleiros e defesas continua sendo estimada e deve ser interpretada como aproximação.
- **Mapas e eventos:** mapas de movimentação, gols, chutes ao gol, kicks e passes; filtros rápidos com contadores, busca por jogador e filtro de primeiro/segundo tempo. Clicar em um evento abre a reprodução dez segundos antes.
- **Feedback de chute:** o marcador do jogador pisca brevemente no momento de um kick registrado.
- **Súmulas:** gerador com modelos Rápida, Completa e Zoeira, campos editáveis, seções opcionais, emojis configuráveis, posições manuais, prévia, cópia e até três templates salvos localmente no navegador.
- **Ajuda e novidades:** janela de novidades apresentada na primeira visita desta versão e painel com atalhos do Replay, Quadro Tático e mouse. O usuário pode abrir as novidades novamente pelo botão na área de Replay.

### Identidade visual e monetização

O favicon do site é servido em `/favicon.svg`.

A integração-base do Google AdSense está incluída no HTML principal com o publisher `ca-pub-7410324895176353`, e o arquivo `/ads.txt` declara o vendedor autorizado. Isso confirma a configuração publicada no código, mas não garante aprovação da conta nem que anúncios já estejam sendo exibidos: a aprovação, a ativação de Auto ads ou a criação/posicionamento de unidades de anúncio dependem das configurações da conta do AdSense e da revisão do Google.

### Validação e publicação

Os testes automatizados cobrem cabeçalho/decodificação HBR2, renderizador, segurança das salas e build Vite. A validação automatizada não substitui a inspeção visual com arquivos HBR2 reais, especialmente para as estatísticas estimadas de goleiros/defesas e a comparação de placares em replays específicos.

O serviço de salas é atualizado separadamente na VPS; atualizar o site não reinicia automaticamente a API de salas. A produção só recebe as mudanças desta branch quando o PR for integrado e o deploy de produção for concluído.



### Atualização da análise HBR2 e experiência do Replay

- **Resumo por equipe:** jogadores em tabelas separadas para equipe verde (lado Red lógico) e equipe vermelha (lado Blue lógico). O MVP pode ser escolhido manualmente em qualquer linha ou voltar à sugestão automática.
- **Uniformes:** opção para alternar entre as cores e listras registradas no replay e um uniforme padrão de uma cor para cada equipe.
- **Mapas de calor:** o mapa individual fica logo abaixo da lista de jogadores. A intensidade azul representa a concentração de ações, sem mudar a cor conforme a equipe.
- **Gols e assistências no campo:** o mapa de gols parte da posição de onde saiu o chute e traça o caminho até a linha do gol. Quando há assistência registrada, a jogada anterior também é desenhada entre o passe e o chute final.
- **Eventos de defesa:** o filtro Defesa apresenta intervenções estimadas a partir de chutes que não terminaram em gol e da posição aproximada do goleiro. É uma estimativa, não uma marcação oficial do replay.
- **Ajuda e novidades:** a barra do Replay tem acesso direto aos atalhos, e o painel de novidades tem seletor de idioma.
- **Referências de desenvolvimento:** os arquivos de inspiração não fazem parte da versão final do projeto.

### Redirecionamento do domínio Vercel

O arquivo `vercel.json` redireciona todas as rotas de `tacticalboardhaxball.vercel.app` para `https://haxballboard.netlify.app`. O redirecionamento passa a valer assim que a configuração for implantada pelo Vercel.
