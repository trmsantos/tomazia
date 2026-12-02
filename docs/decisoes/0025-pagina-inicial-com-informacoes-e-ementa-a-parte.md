# 0025. Página inicial com as informações e a ementa numa página à parte

- Data: 2026-11-30
- Estado: aceite (Tomás, 2026-11-30)

> **Nota de 2026-11-30:** o Tomás mudou «ementa» para «menu» no texto
> visível, no público e na gestão. O botão é "Ver o menu", o `<h1>` é "Menu",
> o `<title>` é "Menu · Bar da Tomazia" e o endereço passa de `/ementa` a
> `/menu` (o `/ementa` e as âncoras `#ementa*` vão para `/menu` com
> `replaceState`). Os nomes internos (ficheiros, componentes, `/api/ementa`,
> tabelas, ids como `lista-da-ementa`) não mudam. Onde este ADR diz «ementa»
> e `/ementa`, leia-se o texto visível «menu» e o endereço `/menu`.

## Contexto

A especificação ("Ecrãs públicos", linhas 140-152) desenha uma página só, com
a ementa a meio: cabeçalho, cartão de cima, chips, ementa, eventos, galeria,
Visita-nos, rodapé. A F3-02 fixou "a ementa aparece sem um toque" e o R-02
mediu-o no 390×844. A consequência é que, para chegar aos eventos, à galeria
ou à morada, é preciso passar por ~140 produtos de 11 categorias; foi por isso
que nasceu a F3-09 (Atalhos).

A 2026-11-30 o Tomás pediu que a página inicial tenha as informações todas e
que a ementa passe para uma página à parte, aberta por um botão grande no
cartão de cima. Aprovou esta ordem: cabeçalho, cartão bordô com "Ver a
ementa", cartão das novidades, Eventos, Galeria, Visita-nos, rodapé.

O frontend não tem router: o `main.tsx` escolhe pelo `pathname` entre a gestão
(carregada à parte) e o `App` público. O projeto evita dependências (ADR 0008,
ADR 0012) e o pacote público está em ~86,8 de 100 kB (Q-02).

## Decisão

1. **Duas páginas públicas: `/` (inicial) e `/ementa`.** A inicial segue a
   ordem aprovada pelo Tomás. A `/ementa` tem o cabeçalho, "Voltar", o `<h1>`
   "Ementa", os chips, a pesquisa e a lista. Os títulos de categoria passam a
   `<h2>`.
2. **Encaminhamento próprio, sem biblioteca**, em `frontend/src/lib/rota.ts`:
   `history.pushState`, `popstate` e ligações `<a href>` verdadeiras que só
   intercetam o clique simples. Caminho desconhecido abre a inicial, como hoje.
3. **As páginas ficam montadas depois da primeira visita**, escondidas com
   `hidden`, para o "Voltar" e o recuar do browser devolverem a pessoa à mesma
   posição sem novos pedidos nem esqueletos. A ementa só se pede quando a sua
   página monta.
4. **Foco e título:** numa navegação dentro da app, o foco vai para o `<h1>`
   da página nova (ou, ao voltar, para o "Ver a ementa") e o `document.title`
   muda (`Ementa · Bar da Tomazia`).
5. **Âncoras antigas:** `/#ementa` e `/#ementa-<slug>` passam a `/ementa` por
   `replaceState`.
6. **"Ver a ementa" é o dourado da inicial**, sobre o cartão de destaque, e
   tem de estar à vista sem deslizar no 390×844.

O desenho completo está em
`docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`,
secção 6.

## Consequências

- **A F3-02 deixa de valer num ponto:** "a ementa sem um toque" passa a "a
  ementa a um toque, com o botão à vista sem deslizar". A secção 6 da
  `docs/ecras/R-02.md` deixa de ser critério; a inicial tem o seu próprio
  (o botão à vista).
- **A F3-09 (Atalhos) cancela-se. Decidido pelo Tomás em 2026-11-30.** Sai da
  ordem em `docs/TAREFAS.md`, e a linha 152 da especificação apaga-se.
- A especificação, linhas 138-152, reescreve-se com as duas páginas quando o
  Tomás aprovar. A frase "O QR code da mesa abre diretamente aqui, sem
  formulário" continua verdade quanto ao "sem formulário"; para onde o QR
  aponta decide-se na F5-01.
- O `.htaccess` não muda: a regra do SPA já serve `index.html` em `/ementa`.
  Um teste novo no `test_htaccess_exemplo.py` prende isso.
- A F5-01 leva `/cardapio` e `/cardapio.php` para `/ementa` e acrescenta os
  caminhos novos à lista dos que nenhuma regra pode apanhar.
- O encaminhamento custa ~0,6 kB ao pacote de entrada.
- Os e2e e as capturas que assumem a ementa em `/` passam para `/ementa`.

## Alternativas consideradas

- **A ementa numa Folha ou num painel sobre a inicial.** Sem endereço próprio,
  o recuar do Android fecha o separador, e 140 produtos dentro de um
  `<dialog>` ficam presos no foco do diálogo.
- **`react-router` ou `wouter`.** Duas rotas não justificam uma dependência,
  pelo mesmo raciocínio dos ADR 0008 e 0012.
- **Desmontar a página ao sair.** Mais simples, mas o "Voltar" voltava a pedir
  os eventos e a galeria, mostrava esqueletos e perdia a posição.
- **Manter a página única com atalhos (F3-09).** É o que o Tomás deixou de
  querer.
