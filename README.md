# Simulador de Colisões Elásticas

Seis esferas colidem dentro de um círculo. Cada toque na parede prende **6 linhas** na esfera; se
outra esfera encosta numa linha, ela é cortada. Quem perde todas as linhas some, e a última vence.

O movimento segue só a mecânica, sem roteiro nem ajuda: tamanhos, posições e velocidades são sorteados, e o resto é
consequência. Cada contato é calculado no instante exato, com atrito, rotação e a área real de toque
(teoria de Hertz), e pode ser inspecionado. Há também cinco experimentos clássicos com 2 esferas.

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

O modo offline exige que o site seja aberto por **HTTPS**. A publicação é feita pelo Cloudflare:

1. No painel do Cloudflare: **Workers & Pages → Create → Import a repository** e escolha este
   repositório.
2. Comando de build: `npm run build`. Comando de deploy: `npx wrangler deploy` (lê o
   `wrangler.jsonc`). Cada envio para a `main` publica uma versão nova.
3. No celular, abra o endereço `.workers.dev` que o painel mostrar:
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
  audio/          Som sintetizado com a Web Audio nativa
  ui/             Painel, menus, atalhos e arraste
  pwa/            Offline, atualização e instalação
  app/            Liga tudo: simulador, configurações, tela de erro
tests/unit        Física e lógica (Vitest)
tests/e2e         App completo no navegador (Playwright)
docs/poc          HTML original, mantido como referência
```

O fluxo é de mão única: a `ui` chama ações do `Simulator`, que altera o `World` (física), e o
`Renderer` apenas lê o estado e desenha.

**Tecnologias:** TypeScript, Vite, Tailwind CSS 4, Workbox (via `vite-plugin-pwa`), Vitest e
Playwright. Não há framework de interface: quase tudo acontece no canvas, e o app fica mais leve.
