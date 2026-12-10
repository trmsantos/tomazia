# F3-12 Imagens no tamanho em que se mostram — desenho

- Data: 2026-12-10
- Aprovado pelo Tomás a 2026-12-10, em conversa. As escolhas marcadas como **(chamada minha)** ficam para ele confirmar ao ler.
- Decisão em ADR 0030.

## Porquê

O LCP da página inicial é o cartaz do primeiro evento. O ficheiro tem 207 KB e 900×1200 px, mas aparece a 346×230. A galeria, quando fica acima da dobra, carrega ~1,1 MB. No CI, a mediana em «Slow 4G» fica entre 3,5 e ~6,5 s, e o Q-01 pede 2,5 s (ADR 0029, ponto 9). Hoje o browser descarrega sempre o original, porque não tem outra opção.

## Objetivos

- Cada foto aprovada e cada cartaz passam a ter versões mais pequenas, guardadas ao lado do original.
- O cartaz e a galeria do público pedem a versão que serve ao ecrã, com `srcset`/`sizes`.
- O assert do LCP no `lighthouserc.json` passa de `warn` a `error` se a mediana no CI ficar ≤ 2500 ms.
- A 390 px e DPR 1, nenhuma imagem servida tem mais do dobro da largura em que se mostra.

## Fora do âmbito

- O Visualizador continua a abrir o original.
- A gestão não muda: miniaturas da moderação e pré-visualização do cartaz.
- As imagens importadas do site antigo (F2-08) não têm nomes do padrão da app. Ficam só com o original.
- Não se mexe no perfil de medição do Lighthouse.

## O que nunca pode acontecer

- Uma versão pequena de uma foto pendente ou rejeitada aparecer em `MEDIA_DIR`. É o S-03: o que não está aprovado nunca é público.
- Uma versão pequena ficar em disco depois de o original ser eliminado.
- Faltar uma versão pequena e a imagem desaparecer do site.

## Abordagens

1. **Nomes derivados no disco (escolhida).** As versões chamam-se `<nome sem .webp>-<largura>.webp` e ficam na mesma pasta que o original. Não há migração nem colunas novas, e o contrato da API não muda.
2. **Colunas na BD com os nomes das versões.** Obrigava a uma migração e a mudar o contrato, sem ganho nenhum: os nomes derivam-se do original.
3. **Redimensionar no pedido.** Gastava CPU no Passenger e obrigava a uma cache.

A `docs/TAREFAS.md` previa «migração que só acrescenta». O ADR 0030 regista porque deixou de ser precisa.

## Desenho

### Larguras: 480, 640 e 960 px (chamada minha)

São larguras e não o lado maior, porque o `srcset` com descritores `w` precisa da largura real. O frontend não conhece as dimensões das imagens.

Antes propus 480 e 960. Mudei porque o Lighthouse emula um telemóvel com DPR 1,75: o cartaz de 346 px CSS precisa de ~606 px físicos. Só com 480 e 960, o browser escolhia a de 960, igual ao original de 900 do CI, e o LCP não ganhava nada. Com a de 640:

| Ecrã | Versão escolhida |
|---|---|
| DPR 1 | 480 |
| DPR 1,75 | 640 |
| DPR 2 e 3 | 960 |

Uma versão nunca amplia a imagem. Se o original for mais estreito, a versão fica com a largura dele.

### Backend: `app/services/imagens.py`

Uma função nova recebe o WebP já recodificado e devolve as três versões. A entrada é sempre nossa e já validada, por isso não volta a passar pelas guardas do S-11. A função não escreve em disco, tal como o `recodificar`.

### Ciclo de vida das fotos (`app/services/fotos.py`)

- **Envio:** grava as versões em `pendentes/`, ao lado do original.
- **Aprovação:** move as versões para `MEDIA_DIR` só **depois** do `commit`, e sem que uma falha estrague a aprovação. Se não der, as versões ficam privadas em `pendentes/` e o frontend usa o original. Nunca ficam em `MEDIA_DIR` antes de a foto estar aprovada.
- **Rejeição:** apaga as versões em `pendentes/` e em `MEDIA_DIR`.
- **Eliminar uma aprovada:** apaga as versões junto com o original, com a regra 10.

### Cartaz (`app/services/cartazes.py`)

- **Guardar:** grava as versões a seguir ao original.
- **Apagar o órfão (`apagar_se_orfao`):** apaga também as versões. As guardas são as mesmas: o padrão do nome inteiro e um ficheiro regular.

### Script `backend/scripts/gerar_versoes.py`

- Corre-se uma vez no servidor depois do deploy. Corre o Tomás, porque eu não chego ao servidor.
- Percorre o `MEDIA_DIR`, só pelos nomes do padrão da app, e cria as versões que faltam.
- Pode correr-se várias vezes sem estragar nada.
- No fim diz quantas criou, quantas já existiam e quantas falharam.
- Estados de saída distintos para «correu bem», «falharam algumas» e «não consegui ler a pasta» (regra 10).

### Frontend

Uma função partilhada (ex. `lib/imagens.ts`) recebe o nome do ficheiro e devolve o `srcset`, mas só para nomes do padrão da app. Para os outros não devolve nada.

- **Cartaz e galeria:** `srcset` mais `sizes` com a largura real do layout a 390 px e a 1024 px.
- **Uma versão que falha** (por exemplo, antes de o script correr): a imagem tenta outra vez só com o original. A caixa vazia de hoje (o cartaz desaparece, a foto fica cinzenta) só aparece se o original também falhar.

### CI

O job `lighthouse` passa a `error` se a mediana medida neste PR ficar ≤ 2500 ms. O seeder do CI (`tests/semear_dados_falsos.py`) já grava as imagens com o `recodificar`; passa a gravar também as versões, pela mesma função nova.

## Risco

Mesmo com imagens pequenas, o cartaz só começa a carregar depois do JS e da resposta da API, por isso os 2,5 s podem não chegar. Nesse caso, o PR mostra a mediana medida, o assert fica em `warn` e o Tomás decide o passo seguinte. O perfil de medição não muda.

## O que fica para quem implementa

- Os nomes das funções.
- Os valores do `sizes`, medidos no layout real.
- A forma do retry no `onError`.
