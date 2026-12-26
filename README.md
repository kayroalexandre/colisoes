# Simulador de Colisões Elásticas

Simulador interativo de duas esferas colidindo dentro de um círculo, sem gravidade nem atrito. Cada
ponto de contato (POC) é calculado no instante exato e pode ser inspecionado: normal, tangente,
impulso e velocidades antes e depois.

É um **PWA** (Progressive Web App): abre no navegador, pode ser instalado no celular ou no computador
e funciona sem internet depois da primeira visita.

## Rodar no computador

Requer Node.js 22.12 ou mais recente.

```bash
npm install
npm run dev                       # desenvolvimento, com atualização automática
npm run build && npm run preview  # versão final, com o modo offline ativo
```

## Instalar no celular

O modo offline exige que o site seja aberto por **HTTPS**. O repositório já publica no GitHub Pages:

1. No GitHub, abra **Settings → Pages** e, em **Source**, escolha **GitHub Actions**.
2. Envie o código para a `main` (ou rode o workflow **Publicar** manualmente).
3. No celular, abra `https://<usuario>.github.io/colisoes/`:
   - **Android (Chrome):** menu ⋮ → _Instalar aplicativo_, ou o botão na aba _Config._
   - **iPhone (Safari):** Compartilhar → _Adicionar à Tela de Início_.

Quando sai uma versão nova, o app avisa e só atualiza quando você confirma.

## Comandos

| Comando            | O que faz                                                   |
| ------------------ | ----------------------------------------------------------- |
| `npm run check`    | Formatação, lint, testes unitários, tipos e build           |
| `npm test`         | Testes de física e lógica                                   |
| `npm run test:e2e` | Testes no navegador, desktop e celular (rode o build antes) |
| `npm run format`   | Formata o código                                            |
| `npm run icons`    | Recria os ícones a partir de `public/icon.svg`              |

Na primeira vez, os testes de navegador precisam de `npx playwright install chromium`.

## Organização

```text
index.html        Estrutura da tela
src/
  physics/        Física pura: não conhece tela nem som
  scenarios/      Cenários prontos e aleatórios
  render/         Desenho no canvas, uma camada por arquivo
  audio/          Som das colisões (Tone.js)
  ui/             Painel, menus, atalhos e arraste
  pwa/            Offline, atualização e instalação
  app/            Liga tudo: simulador, configurações, tela de erro
tests/unit        Física e lógica (Vitest)
tests/e2e         App completo no navegador (Playwright)
docs/poc          HTML original, mantido como referência
```

O fluxo é de mão única: a `ui` chama ações do `Simulator`, que altera o `World` (física), e o
`Renderer` apenas lê o estado e desenha.

**Tecnologias:** TypeScript, Vite, Tailwind CSS 4, Tone.js, Workbox (via `vite-plugin-pwa`), Vitest e
Playwright. Não há framework de interface: quase tudo acontece no canvas, e o app fica mais leve.
