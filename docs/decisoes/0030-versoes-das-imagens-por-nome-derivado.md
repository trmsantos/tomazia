# 0030. Versões das imagens a 480, 640 e 960 px, por nome derivado e sem migração

- Data: 2026-12-11
- Estado: proposto (desenho aprovado pelo Tomás a 2026-12-10, em conversa; as larguras e o resultado do Q-01 ficam para ele confirmar no PR da F3-12)
- **O «Feito quando» da F3-12 não se cumpre todo.** O critério dos 2× cumpre-se (ponto 7). O do LCP não: a mediana medida é 4912 ms, acima dos 2500, e o assert continua em `warn` (secção «Resultado do Q-01»).
- Desenho: `docs/superpowers/specs/2026-12-10-F3-12-imagens-tamanho-design.md`

## Contexto

A F3-07 mediu a página inicial com dados falsos (ADR 0029, ponto 9):

- o elemento LCP é o cartaz do primeiro evento, com 207 KB e 900×1200 px, mostrado a 346×230;
- a galeria, quando fica acima da dobra, carrega ~1,1 MB;
- a mediana do LCP em «Slow 4G» fica entre 3,5 e ~6,5 s, e o Q-01 pede 2,5 s.

O browser descarregava sempre o original, porque não tinha outra opção. A `docs/TAREFAS.md` previa uma «migração que só acrescenta» para guardar a versão pequena. Este ADR regista porque deixou de ser precisa.

## Decisão

1. **Nomes derivados, ao lado do original.** As versões de `<nome>.webp` chamam-se `<nome>-480.webp`, `<nome>-640.webp` e `<nome>-960.webp` e vivem na mesma pasta. Só os nomes do padrão da app as têm, verificados com `fullmatch`: as fotos (`<uuid4 hex>.webp`) e os cartazes (`cartaz-<uuid4 hex>.webp`). O padrão está em `PADRAO_NOME_COM_VERSOES` (`app/services/imagens.py`), e o frontend tem uma cópia em `src/lib/imagens/versoes.ts`. As imagens importadas do site antigo (F2-08) ficam só com o original. Não há migração nem colunas novas, e o contrato da API não muda.
2. **Três larguras: 480, 640 e 960 px.** São larguras e não o lado maior, porque o `srcset` com descritores `w` precisa da largura real. A de 640 existe por causa do telemóvel que o Lighthouse emula, com 412 px e DPR 1,75. O cartaz mostra-se a 346 px CSS, o que dá ~606 px físicos. Só com 480 e 960, o browser escolhia a de 960, igual ao original de 900 do CI. Com DPR 1 escolhe a de 480, com DPR 1,75 a de 640, e com DPR 2 e 3 a de 960. Uma versão nunca amplia a imagem: se o original for mais estreito, fica com a largura dele.
3. **Geração.** `imagens.gerar_versoes(webp)` recebe o WebP já recodificado e devolve as três versões, sem metadados e com a mesma qualidade (82). Não escreve em disco, tal como o `recodificar`. `imagens.nomes_das_versoes(nome)` devolve os nomes, ou `{}` para um nome fora do padrão. A escrita, a mudança de pasta e a eliminação ficam em `app/services/versoes.py`. Escrever e mover não levantam: uma versão em falta só faz o frontend usar o original. Apagar devolve os erros a quem chama, que decide se travam a operação: uma versão que fica para trás pode continuar pública (regra 10).
4. **Ciclo de vida das fotos (S-03).**
   - As versões nascem em `pendentes/`, com o original.
   - Passam para `MEDIA_DIR` só **depois** do `commit` da aprovação. Se a mudança falhar, a aprovação mantém-se: as versões ficam privadas em `pendentes/` e o frontend usa o original. Uma versão de uma foto que não está aprovada nunca fica em `MEDIA_DIR`.
   - Rejeitar ou eliminar uma foto apaga as versões em `MEDIA_DIR` e em `pendentes/`. Se uma aprovada não conseguiu mudar de pasta, as versões dela ficaram em `pendentes/`, por isso a limpeza olha para as duas.
5. **Cartaz (ADR 0028).** Guardar o cartaz grava as versões a seguir ao original. O `apagar_se_orfao` apaga também as versões, com as mesmas guardas do original: o padrão do nome inteiro e um `lstat` que só aceita um ficheiro regular, nunca uma ligação simbólica.
6. **Script para as imagens que já existem.** `backend/scripts/gerar_versoes.py` percorre o `MEDIA_DIR` e o `pendentes_dir`, só pelos nomes do padrão, e cria as versões que faltam, na mesma pasta do original. As pendentes têm de entrar: o `aprovar` só move as versões que encontra, nunca as gera, e uma foto por moderar no deploy ficava sem versões para sempre. As versões dela ficam em `pendentes/`, privadas (S-03). Um `pendentes_dir` que não existe é «nada para fazer», porque a pasta só é criada no primeiro envio; qualquer outro erro a lê-lo dá o estado 2. Não reescreve as que já existem e escreve de forma atómica (`.tmp-<uuid>` e `os.replace`), por isso pode correr-se várias vezes. Não segue ligações simbólicas (`lstat` e `O_NOFOLLOW`). No fim diz quantas versões criou, quantas já existiam e quantas falharam (versões, não imagens), e quantos originais desapareceram a meio. Estados de saída: 0 tudo em dia, 1 houve falhas, 2 não conseguiu ler uma das pastas, 3 recusou correr (falta o `AMBIENTE` ou a configuração não carrega). «Não encontrei» e «não consegui procurar» nunca dão o mesmo estado (regra 10).
   - **Corrida com a app.** Se o original desaparecer enquanto o script trata dele (um `eliminar_aprovada`, ou um `aprovar` que falha e devolve o original a `pendentes/`), o script volta a fazer `lstat` ao original depois de escrever as versões e, se ele já lá não está, apaga as que acabou de escrever. Um original que desapareceu não conta como falha. Fica uma janela pequena entre essa verificação e o fim: uma eliminação exatamente aí deixa versões órfãs, e uma aprovação aí deixa-as em `pendentes/` em vez de `media/`. Por isso o script corre-se fora das horas em que o dono modera.
7. **Frontend.** `srcsetDe(ficheiro)` devolve o `srcset` das três versões, ou `undefined` para um nome fora do padrão. O cartaz e a galeria do público usam `srcset` e `sizes`, com a largura medida no layout real:
   - cartaz: `(min-width: 640px) 574px, calc(100vw - 66px)`;
   - galeria: `(min-width: 1024px) 472px, (min-width: 640px) 608px, calc(100vw - 32px)`.

   A 390 px e DPR 1, o browser escolhe a de 480 nos dois: o cartaz mostra-se a 324 px e a foto a 358 px, abaixo do dobro em ambos os casos. O Visualizador e a gestão continuam com o original. O Visualizador só monta a `<img>` quando está aberto. Até à correção desta tarefa, o `<dialog>` fechado pedia o original da primeira foto (1200 px, mostrado a 0 px) ao abrir a página, e isso violava o critério dos 2×. Desde que a miniatura passou a ser a versão de 960, era também um pedido a mais, de 183 KB.
8. **Voltar ao original quando uma versão falha**, por exemplo antes de o script correr. Há dois estados: o primeiro `error` com `srcset` tira o `srcset` e a imagem volta a tentar só com o original. A caixa vazia, em que o cartaz sai do cartão e a foto fica cinzenta, só aparece se o original também falhar.
9. **O seeder do CI** (`tests/semear_dados_falsos.py`) grava as versões com a mesma função e falha se não as conseguir gravar. Um seeder que semeasse sem versões, em silêncio, punha o Lighthouse a medir o caso errado.
10. **As fotos da galeria levam `fetchpriority="low"`** (`PRIORIDADE_DA_FOTO`, em `Galeria.tsx`). A primeira continua `eager` e as outras `lazy`; o cartaz não mudou. Sem isto, o Chrome subia a primeira foto a `High` em parte das corridas, e ela dividia a rede com o cartaz. Medido, a mediana com eventos passou de 5058 para 4912 ms, e sem eventos de 3404 para 3394 ms (secção seguinte). A TAREFAS já deixava esta prioridade em aberto.

## Resultado do Q-01 (medido a 2026-12-11)

Medido como no job `lighthouse`:

- build de produção com `VITE_URL_PUBLICA=https://new.bardatomazia.pt` e `npm run lighthouse`, com 3 corridas e o perfil de omissão (ADR 0029, ponto 5);
- backend uvicorn à parte, com uma BD e um `MEDIA_DIR` temporários semeados pelo seeder (`TOMAZIA_PORTA_DA_API`, `TOMAZIA_MEDIA_DIR`);
- máquina do Tomás (macOS, Chrome 159, Lighthouse 13.6.0), não o runner.

Os relatórios tinham pedidos a `/api/` e a `/media/`, todos com 200. As corridas saem bimodais, por isso cada build correu três rondas de 3 corridas. São quatro builds:

- **base:** `d8b1440`, antes da F3-12;
- **F3-12 sem a correção:** com o Visualizador fechado ainda a pedir o original;
- **F3-12 com o Visualizador:** com a correção do Visualizador, sem prioridade na galeria;
- **F3-12:** o build final, em que as fotos da galeria levam também `fetchpriority="low"` (ponto 10).

Nove corridas por build, ordenadas, em ms:

| Build | Corridas | Mediana | Lentas (> 4,5 s) |
|---|---|---|---|
| base | 3906, 3981, 3984, 3986, 3986, 3993, 5932, 5935, 5947 | 3986 | 3 de 9 |
| F3-12 sem a correção | 3832, 3832, 3838, 3840, 4836, 5158, 5263, 5274, 5284 | 4836 | 5 de 9 |
| F3-12 com o Visualizador | 3055, 3536, 3554, 5045, 5058, 5368, 5526, 5530, 5550 | 5058 | 6 de 9 |
| **F3-12** | 3539, 3540, 3544, 3835, 4912, 5036, 5043, 5049, 5056 | **4912** | 5 de 9 |

A mediana por ronda de 3 corridas, a que o CI publica, foi:

- base: 3986, 3984 e 5932;
- F3-12 sem a correção: 5274, 3840 e 3832;
- F3-12 com o Visualizador: 5526, 5045 e 5058;
- F3-12: 3540, 5043 e 5036.

- **Mediana medida: 4912 ms** nas nove corridas do build final. Uma das três rondas ficou em 3540 ms; as outras duas, acima dos 5000.
- **Elemento LCP:** o `<img>` do cartaz do primeiro evento, mostrado a 346×230, com `fetchpriority="high"`. O `currentSrc` é `/media/cartaz-<hex>-640.webp`, com 141 767 bytes transferidos. Antes era o original, com 207 142 bytes.
- **Galeria:** a 412 px e DPR 1,75 pede a versão de 960. A foto mostra-se a 378 px CSS, o que dá ~662 px físicos e passa os 640. São ~145 KB por foto, contra ~182 KB do original.
- **O original da primeira foto já não é pedido** desde a correção do Visualizador, em nenhuma das 18 corridas.
- **A primeira foto da galeria nunca sobe a `High`** no build final. Em 4 das 9 corridas, foi pedida antes do cartaz.
- **`/media/` transferido na carga da página:** 1 114 795 bytes na base, 1 053 399 na F3-12 sem a correção e 870 592 desde a correção do Visualizador.

**O assert do LCP fica em `warn`.** Não se mexeu no perfil de medição (ADR 0029, ponto 5).

**O que as versões mudaram, dito com cuidado.** Há menos bytes, e as corridas rápidas ficaram mais rápidas:

| Build | Corridas rápidas |
|---|---|
| base | ~3,9–4,0 s |
| F3-12 sem a correção | ~3,83 s |
| F3-12 com o Visualizador | 3,06–3,55 s |
| F3-12 | 3,54–3,84 s |

Mas as corridas lentas, de ~4,9–5,9 s, ficaram mais frequentes:

| Build | Lentas | Mediana de nove corridas |
|---|---|---|
| base | 3 de 9 | 3986 ms |
| F3-12 sem a correção | 5 de 9 | 4836 ms |
| F3-12 com o Visualizador | 6 de 9 | 5058 ms |
| F3-12 | 5 de 9 | 4912 ms |

A prioridade baixa na galeria tirou 146 ms à mediana (~3 %), mas isso cabe no ruído de nove corridas. Na mediana, a F3-12 continua pior do que a base. Com nove corridas por build, não dá para afirmar que a diferença na frequência das lentas seja real e não ruído. Também não dá para afirmar que a F3-12 melhorou o Q-01: na mediana, não melhorou.

**Sem eventos** (BD temporária semeada e com a tabela `eventos` esvaziada; 3 corridas cada). Aqui o elemento LCP é a primeira foto da galeria, na versão de 960:

| Build | Corridas | Mediana |
|---|---|---|
| F3-12 com o Visualizador | 3401, 3404, 4751 | 3404 |
| F3-12 | 2387, 3394, 3418 | 3394 |

A prioridade baixa não piora o caso em que a galeria é o elemento LCP.

**O que distingue as corridas lentas, até onde os relatórios mostram.** No build com o Visualizador corrigido e sem prioridade na galeria, em 4 das 6 lentas, a primeira foto da galeria foi pedida *antes* do cartaz e com prioridade `High`: o Chrome sobe a prioridade às primeiras imagens grandes da janela. Nas 3 rápidas, o cartaz foi pedido primeiro e a foto ficou com `Low`. Nas outras 2 lentas, a ordem e as prioridades são iguais às das rápidas, e os relatórios não mostram a diferença. Nos dois builds anteriores, a primeira foto teve sempre `Low`, por isso esta explicação não cobre as lentas deles. No build final, com `fetchpriority="low"`, a foto nunca sobe a `High`. Mesmo assim:

- nas 4 corridas em que as fotos foram pedidas antes do cartaz, todas foram lentas;
- das 5 em que o cartaz foi pedido primeiro, 4 foram rápidas e 1 lenta.

A ordem parece seguir qual das respostas chega primeiro, a de `/api/galeria` ou a de `/api/eventos`. A hipótese é o Lantern: o grafo pessimístico conta todos os pedidos começados antes do LCP observado, e as fotos da galeria começam todas antes dele. Não está provado.

A causa que sobra, com os números do build final:

1. **A cadeia antes da imagem.** O cartaz só se descobre depois de três passos: o HTML, o JS (91 KB comprimidos, mais 94 KB de fontes ao mesmo tempo) e a resposta de `/api/eventos`. O Lighthouse diz «Request is discoverable in initial document: false». No perfil simulado (150 ms de RTT, 562 ms de latência por pedido, ~1,47 Mb/s, CPU 4×), cada passo custa centenas de milissegundos antes de a imagem começar.
2. **A rede partilhada.** O cartaz (142 KB) descarrega ao mesmo tempo que cinco versões de 960 da galeria, com ~145 KB cada. A ~184 KB/s, o `/media/` (~870 KB) são ~4,7 s de rede; o cartaz sozinho seriam ~0,8 s. Com `fetchpriority="low"`, as fotos já não ganham `High`, mas, quando são pedidas antes do cartaz, a simulação continua a pô-las à frente dele.
3. **As imagens do seeder são ruído suavizado**, e o ruído quase não comprime: a versão de 640 do cartaz ainda pesa 68 % do original. Uma fotografia real, à mesma largura, pesa muito menos. Isto torna a medição do CI pessimista, mas o seeder é o que o CI mede.

Passos possíveis, por decidir pelo Tomás. Nenhum está nesta tarefa:

- a galeria só pede as fotos depois de os eventos responderem, ou fica toda `lazy` quando há eventos. Ataca a ordem dos pedidos, mas atrasa a galeria quando ela está acima da dobra;
- a galeria a DPR 1,75 escolhe a de 640 em vez da de 960, com um `sizes` mais justo ou uma largura intermédia;
- os dados do primeiro evento passam a vir no HTML. Na F3-07 isto só tirou ~230 ms e partia outros testes.

## Consequências

- **Deploy: o Tomás corre o script uma vez, por SSH, depois do deploy da F3-12.**

  ```bash
  cd ~/tomazia_api
  ls -d "$HOME"/virtualenv/tomazia_api/*/bin/activate
  ```

  O `ls` tem de imprimir **uma** linha. Com mais do que uma, há mais do que uma versão de Python configurada: para, e vê no Setup Python App qual é a que serve a app (como em `docs/legado/importacao.md`). Com uma linha só, e fora das horas em que o dono modera (ponto 6):

  ```bash
  source "$(ls -d "$HOME"/virtualenv/tomazia_api/*/bin/activate)"
  AMBIENTE=producao python scripts/gerar_versoes.py
  ```

  O estado de saída tem de ser 0. Com 1, os nomes que falharam vão para o `stderr`: essas imagens continuam a mostrar-se pelo original. As fotos que estavam por moderar também ganham versões, em `pendentes/`, e o `aprovar` move-as. Com 2 ou 3, não fez nada. Até o script correr, as imagens antigas mostram-se pelo original: o pedido à versão dá 404 e o frontend volta ao original (ponto 8). O script não precisa de outro deploy e pode repetir-se.
- O disco cresce. Com as imagens de ruído do seeder, as três versões somam ~1,7× o original de uma foto (305 KB contra 182 KB) e ~2,2× o de um cartaz (452 KB contra 207 KB). Uma fotografia real comprime melhor e ocupa menos.
- Um nome novo de imagem que deva ter versões obriga a mudar o padrão nos dois lados, em `PADRAO_NOME_COM_VERSOES` e em `NOME_DA_APP`.
- O Q-01 continua a avisar e não bloqueia: o «o PR da F3-12 passa-o a `error`» do ADR 0029, ponto 9, não se cumpriu. O ponto 9 aponta para aqui.

## Alternativas recusadas

- **Colunas na BD com os nomes das versões.** Obrigavam a uma migração e a mudar o contrato da API, sem nenhum ganho: os nomes derivam-se do original.
- **Redimensionar no pedido.** Gastava CPU no Passenger, a cada pedido ou a cada falha de cache, e obrigava a manter uma cache em disco com as mesmas guardas do S-03.
- **Só 480 e 960.** No telemóvel do Lighthouse, o cartaz escolhia a de 960, que não é mais pequena do que o original do CI (ponto 2).
