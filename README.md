# JOJO Haxball — Tactical Board & Replay Studio

**Site oficial:** [haxballboard.netlify.app](https://haxballboard.netlify.app)

Plataforma gratuita para montar jogadas, revisar partidas de Haxball e compartilhar análises táticas.

## Funcionalidades

- **Quadro Tático:** formações, posicionamento, desenhos, setas, sombras e compartilhamento de jogadas.
- **Replay Studio:** reprodução de arquivos `.hbr2`, câmera, linha do tempo, estatísticas, mapas, anotações e exportação de lances.
- **Salas compartilhadas:** convites, chat e revisão simultânea com permissões de desenho.
- **Desafio:** experiência 3v3 baseada no estádio Bazinga. A versão de jogo atual é a **V24**. O Modo Infinito solicita cenários validados ao motor HBR2 pela API da VPS; o caminho interno `/desafio-v13.html` foi mantido como rota compatível para não quebrar o carregador e links existentes.

## Organização

| Caminho | Responsabilidade |
| --- | --- |
| `index.html`, `main.js` | Aplicação principal e Quadro Tático |
| `src/replay/` | Reprodução, renderização, análise e anotações |
| `src/replay-layout.js`, `src/replay-layout.css` | Layout do Replay Studio |
| `public/challenge-app.js` | Carregador da aba Desafio |
| `public/desafio-v13.html` | Página servida à aba Desafio; conteúdo atual V24 |
| `desafio-v24.html` | Arquivo-fonte da versão V24 |
| `robo-replays/desafio-v13.html` | Cópia de auditoria sincronizada com a página publicada |
| `BAZINGA.hbs` | Referência do estádio e da física Bazinga |
| `server/` | API de salas, perfis e ranking |
| `deploy/` | Scripts de instalação e atualização da VPS |
| `replays/`, `robo-replays/dataset/` | Amostras HBR2 e dados de replay |
| `docs/` | Documentação técnica e identidade visual |

## Desenvolvimento local

Requisitos: **Node.js 24**, a mesma versão usada no build da Netlify.

```bash
npm ci
npm run dev
```

Build de produção:

```bash
npm run build
```

O Vite gera o site em `dist/`. O build executa o download limitado dos assets usados pelo Replay Studio.

### API de salas

O serviço Node roda separadamente:

```bash
npm run start:rooms
```

Para desenvolvimento local, configure `VITE_ROOMS_API_URL=http://127.0.0.1:3400`. O arquivo versionado `.env.production` contém somente o endereço público da API, não credenciais.

## Testes

```bash
npm run test:ui
npm run test:challenge-ranking
npm run test:rooms
npm run test:replay
npm run test:renderer
npm run test:annotations
npm run test:replay-gif
```

Execute os testes relacionados à área alterada antes de publicar mudanças.

## Publicação

- **Site:** a Netlify constrói a branch `main` com `npm run build`.
- **VPS:** a API de salas é atualizada separadamente. Um commit do site não reinicia nem modifica o serviço da VPS.

A atualização do runtime da VPS é documentada em `deploy/`. A API lê somente `tactical-knowledge.json` da memória HBR2 (ACL restrita ao usuário `www-data`) e grava histórico pseudonimizado por conta em `ROOMS_DATA_DIR/hbr2-infinite-history/`. Na pasta do serviço, o script de atualização é:

```bash
sudo bash deploy/update-rooms-runtime.sh
```

## Segurança e dados

- Não versione tokens, senhas, chaves privadas, cookies ou arquivos de ambiente com credenciais.
- Não publique replays de terceiros sem autorização.
- Mantenha dados de runtime, backups e credenciais fora do repositório.
- `BAZINGA.hbs` é a referência do campo e da física do Desafio; alterações exigem revisão e testes específicos.

## Ciclo diário de modelos HBR2

A HBR2 mantém snapshots táticos diários em `modelos-desafio/`. Cada snapshot contém o modelo candidato, o relatório do que foi observado e a avaliação comparativa. O gerador só passa a usar um novo snapshot após benchmark favorável e aprovação humana. Consulte [docs/hbr2-daily-model-cycle.md](docs/hbr2-daily-model-cycle.md) para instalação, publicação e comandos de aprovação.
