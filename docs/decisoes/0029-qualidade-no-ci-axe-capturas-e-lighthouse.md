# 0029. Qualidade no CI: axe e capturas num job, Lighthouse a bloquear com o backend real

- Data: 2026-12-07
- Estado: aceite (Tomás, 2026-12-07)
- Decidido pelo Tomás em 2026-12-07: pontos 1 e 2 abaixo. O resto é proposta do arquiteto, para o Tomás aceitar ou mudar.

## Contexto

A F3-07 pede Q-01, Q-02 e Q-03 a correr no CI. Hoje:

- O Q-02 já corre (`npm run size` no job `frontend`).
- O Q-03 é medido por cerca de vinte specs Playwright, cada um com a sua cópia do filtro `serious | critical`. Corre só localmente, porque o `ci.yml` não instala browser nenhum.
- O Q-01 não é medido em lado nenhum. A F3-11 acrescenta a fotografia que ele vai medir.

A bateria Playwright inteira tem cerca de 50 ficheiros e 20 000 linhas. Corrê-la no CI custava muito mais do que os 3 a 4 minutos de orçamento.

## Decisão

1. **(Tomás)** O CI ganha um job `e2e` que corre só os testes marcados com `@ci`: axe em cada página pública e de gestão, sem violações `serious` nem `critical` (Q-03), e uma captura 390×844 de cada ecrã, guardada como artefacto. O resto da bateria continua local.
2. **(Tomás)** O Q-01 mede-se com Lighthouse CI (`@lhci/cli`, dependência nova) num job `lighthouse` que bloqueia o merge: 3 corridas, mediana do `largest-contentful-paint` ≤ 2500 ms.
3. **(aceite)** O job `e2e` corre contra o servidor de desenvolvimento do Vite, com a API intercetada pelos mesmos `fingir*` dos e2e de hoje. Assim é determinista e cobre estados que uma base de dados só não tem (menu vazio, galeria sem fila). Não há Python neste job.
4. **(aceite)** O job `lighthouse` mede o **build de produção** (`vite build` + `vite preview`) com o **backend real** (uvicorn) sobre uma base de dados de dados falsos, semeada por um script que vive em `backend/tests/` e por isso nunca chega ao servidor (S-12). Um LCP medido com a API intercetada, ou com a API a falhar, media um ecrã que ninguém vê. O `vite preview` herda o proxy de `/api` do `server.proxy`, e o plugin do `media/` passa a servir também no `preview`.
5. **(aceite)** O throttling é o de omissão do Lighthouse para telemóvel: simulado (Lantern), 150 ms de RTT, cerca de 1,6 Mb/s e CPU 4×. É o perfil a que o Lighthouse chama "Slow 4G". É mais apertado do que "4G" e fica assim de propósito: não se afina o perfil para o critério passar.
6. **(Tomás)** O preview serve **com gzip**, como a produção: o Tomás confirmou a 2026-12-07 que `https://new.bardatomazia.pt/` responde com `Content-Encoding: gzip`, apesar de o `deploy/htaccess.exemplo` não ligar o `mod_deflate` (é o alojamento que comprime). A compressão é a do próprio `vite preview` (≥1024 B, sem `Vary`); `src/qualidade/media-no-preview.test.ts` (d) falha se deixar de ser.
7. **(aceite)** Os relatórios do Lighthouse ficam em `filesystem` e sobem como artefacto. Nunca usam `temporary-public-storage`, que publica o relatório num serviço da Google.
8. Os dois jobs entram no `needs` do `resumo`, que continua a ser o único check que decide.
9. **(Tomás, 2026-12-09) O Q-01 avisa até à F3-12.** Com o `media/` semeado, o elemento LCP da inicial é o cartaz do primeiro evento (207 KB, 900×1200 mostrado a 346×230), e a galeria, quando está acima da dobra, divide a rede com ele (~1,1 MB). Medido a 2026-12-09: mediana entre 3,5 e ~6,5 s conforme a prioridade que o Chrome dá ao cartaz; pedir os dados no HTML só tirava ~230 ms e partia outros testes. Nenhuma mudança de atributos chega aos 2,5 s. Por isso o assert do LCP fica em `warn` (o job corre, mede, publica o relatório e mostra o valor, mas não falha por ele) até à **F3-12 Imagens no tamanho em que se mostram**; o PR da F3-12 passa-o a `error`. O job continua a falhar se não conseguir medir (servidor que não arranca, Chrome que não abre). A galeria fica acima da dobra a 390×844 com 0 eventos, com os eventos a carregar e quando os eventos falham, e abaixo quando há eventos. O cartaz do primeiro evento já carrega com `fetchpriority="high"` e sem `lazy` (é o elemento LCP; a prática recomendada, mesmo que o Lantern o pontue pior).
   - **Resultado da F3-12 (2026-12-11), ADR 0030: o «o PR da F3-12 passa-o a `error`» não se cumpriu.** Com as versões de 480/640/960 px, o cartaz passa a pedir a de 640 (142 KB), e as fotos da galeria cedem a prioridade ao cartaz. Mesmo assim, a mediana local de nove corridas fica em 4912 ms, acima dos 2500. Antes da F3-12 era 3986 ms. Por isso o assert continua em `warn`, sem mexer no perfil. O ADR 0030 regista as corridas, as causas que sobram e os passos possíveis, que o Tomás decide.

## Consequências

- O CI fica com sete jobs. Os dois novos correm em paralelo com o `backend` (cerca de 10 minutos), por isso o tempo de parede quase não sobe. O custo em minutos é de 3 a 4 por job.
- `@lhci/cli` traz dependências transitivas. Se a `auditar-npm.sh` acusar algo novo, para-se e pergunta-se ao Tomás. Não se acrescenta à allowlist em silêncio.
- O LCP no runner tem ruído: o CPU do runner entra na simulação. A mediana de 3 corridas tira a maior parte, mas não toda: a F3-12 mediu corridas em dois grupos, rápidas e lentas, e com poucas corridas a mediana pode cair em qualquer um deles (ADR 0030, «Resultado do Q-01»). Se o job falhar sem mudança no frontend, o caminho é olhar para o `benchmarkIndex` no relatório e trazer o caso ao Tomás. Não se sobe o limite nem se muda o perfil.
- Uma página nova (P-03 `/privacidade`, P-04 `/novidades/cancelar`) entra no catálogo `@ci` na própria tarefa. O teste "o catálogo cobre todas as páginas" fica vermelho até ela entrar.

## Alternativas recusadas

- **Correr toda a bateria Playwright no CI:** mais de 15 minutos, muito acima do orçamento (Tomás, 2026-12-07).
- **Lighthouse sobre `dist/` estático, sem API:** o ecrã inicial ficava em erro, e o LCP medido era o de uma página que não existe em produção.
- **Lighthouse com a API intercetada:** o `lhci` não interceta pedidos na corrida medida. Seria preciso um servidor de imitação com as fixturas do frontend, mais código para manter alinhado com o contrato, quando o backend real já o cumpre.
- **`temporary-public-storage`:** envia o relatório para fora sem necessidade.
