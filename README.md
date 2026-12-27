# Colisões

Seis esferas colidem dentro de um círculo. Todas saem com **6 linhas** presas à parede e ganham mais
6 a cada toque nela; se outra esfera encosta numa linha, ela é cortada. Quem perde todas as linhas some, e a última vence.

**Como se joga:** escolha uma esfera e segure o dedo (ou o mouse, ou as setas) na arena para
atraí-la. A atração é fraca, como uma gravidade: curva, freia ou apressa aos poucos, e a inércia
continua mandando. O anel branco mostra o fôlego, que volta com o tempo e com linhas cortadas. As
linhas ficam protegidas nos primeiros 5 s, e aos 30 s a parede começa a fechar.

As outras cinco são pilotadas por uma **inteligência artificial própria**, pela mesma regra de
atração. Cada contato é calculado no instante exato, com atrito, rotação e a área real de toque
(teoria de Hertz). Há também cinco experimentos clássicos com 2 esferas.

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
| `npm run train`    | Treina a IA do zero e grava os pesos (alguns minutos)       |
| `npm run icons`    | Recria os ícones a partir de `public/icon.svg`              |

Na primeira vez, os testes de navegador precisam de `npx playwright install chromium`.

## A inteligência artificial

Uma rede neural pequena (13 entradas, camadas de 24 e 12 neurônios, 1 saída) estima a chance de cada
esfera vencer, olhando linhas, posição, velocidade e ameaças. Ela tem dois usos:

- **Placar:** a porcentagem de cada esfera durante a partida.
- **Pilotos:** cada rival imagina puxar para alguns lados, simula cada futuro na física do jogo e
  fica com o que a rede prefere. O nível muda quantos lados avalia, quão longe enxerga e quanto erra.

O treino (`scripts/train.ts`) não usa dados externos nem bibliotecas: a rede joga contra si mesma e
aprende com quem venceu. O resultado fica em `src/ai/weights.json` e roda no aparelho, sem internet.
Se mudar as regras ou a física do jogo, treine de novo.

## Organização

```text
index.html        Estrutura da tela
src/
  physics/        Física pura: não conhece tela nem som
  ai/             Rede neural, pesos treinados e pilotos
  game/           Regras da disputa, atração e histórico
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
