// @vitest-environment node
/**
 * F3-01 — o texto visível dos componentes é português de Portugal.
 *
 * Critério Q-05 da especificação e regra 6 do `CLAUDE.md`. É uma varredura
 * de texto, como a do S-13, e vale pela mesma razão: ninguém escreve
 * "cardápio" de propósito, escreve-o distraído, e numa revisão de 400
 * linhas a palavra passa.
 *
 * Âmbito: `src/components/**`, `src/demonstracao/**` e `src/pages/**`. A
 * pasta dos ecrãs entra na F3-02 (12.10), com o primeiro ecrã a sério — e as
 * sentinelas crescem com ela, senão a varredura de uma pasta que não existe
 * passa por "não encontrei nada".
 *
 * **O que esta varredura deixa passar:** texto vindo da API (um produto
 * chamado "Cardápio" é do dono, não nosso) e frases construídas por
 * concatenação. A contagem de resultados da ementa
 * (`{n} produtos encontrados.`) é concatenação, e por isso tem teste próprio
 * para o singular e para o plural em `src/pages/publico/Ementa.test.tsx`.
 *
 * O que cada regra apanha, e porquê:
 *  - **«ementa» no texto visível**: o Tomás mudou «ementa» para «menu» em
 *    2026-11-30 (P-01, regra 6). Os nomes internos (ficheiros, componentes,
 *    `/api/ementa`, ids como `lista-da-ementa`) ficam como estão; o que se
 *    recusa é a palavra no texto que chega ao ecrã. Ver `ementaVisivel`.
 *  - **palavras de pt-BR**: a lista da regra 6. Uma delas é "arquivo": em
 *    PT-PT um ficheiro é um ficheiro. (Se um dia a gestão precisar de
 *    "Arquivo" como nome da secção dos eventos passados — F4-03 —, é outra
 *    palavra e discute-se então, fora desta varredura.)
 *  - **gerúndio brasileiro** ("Guardando", "Carregando"): o nosso é "A
 *    guardar…".
 *  - **reticências com três pontos**: `…` é um caractere (U+2026). Três
 *    pontos quebram a linha no sítio errado e lêem-se "ponto ponto ponto".
 *  - **etiquetas em maiúsculas**: a especificação proíbe-as — "Fica de
 *    fora: (…) etiquetas em maiúsculas".
 *  - **seta e emojis**: também na lista do que fica de fora.
 *  - **espaço antes do €**: tem de ser inquebrável (U+00A0). Com um espaço
 *    normal, "6,50 €" parte-se em duas linhas no fim de uma linha de
 *    ementa, e o preço aparece sozinho na linha seguinte.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { COMPONENTES_DA_F3_01 } from "./testes/componentes";
import {
  FICHEIROS_DA_F3_02,
  FICHEIROS_DA_F3_03,
  FICHEIROS_DA_F3_04,
  FICHEIROS_DA_F3_05,
  FICHEIROS_DA_F3_06A,
  FICHEIROS_DA_F4_01,
  FICHEIROS_DA_F4_02,
  FICHEIROS_DA_F4_03,
  FICHEIROS_DA_F4_04,
  FICHEIROS_DA_F4_05A,
  FICHEIROS_DA_F4_05B,
} from "./testes/ecras";
import {
  RAIZ_FRONTEND,
  caminhoRelativo,
  exigirSentinelas,
  lerTexto,
  listarFicheiros,
} from "./testes/percorrer-arvore";

const PALAVRAS_DE_OUTRO_PORTUGUES = [
  "cardápio",
  "arquivo",
  "deletar",
  "salvar",
  "usuário",
  "aplicativo",
  "tela",
  "você",
];

/**
 * Os únicos ficheiros em que «arquivo» é o nome de uma secção de eventos (ver a varredura de
 * pt-BR); `gestao-eventos.ts` só o diz como o nome da lista do contrato (`arquivo`).
 */
const ARQUIVO_E_UMA_SECCAO: ReadonlySet<string> = new Set([
  "src/pages/gestao/eventos/textos.ts",
  "src/pages/gestao/eventos/EventosGestao.tsx",
  "src/pages/gestao/eventos/LinhaDoEvento.tsx",
  "src/lib/api/gestao-eventos.ts",
]);

/** As formas aceites nesses ficheiros: «Arquivo», «o/no/do/ao arquivo», o campo `.arquivo` e a chave `arquivo:`. */
const FORMAS_DO_ARQUIVO_DA_SECCAO =
  /\b(?:[Oo]s?|no|do|ao|pelo|um) arquivo\b|\bArquivo\b|\.arquivo\b|\barquivo\s*[:,)\]]|\barquivo\s*$|"arquivo"/g;

const SIGLAS_PERMITIDAS = new Set([
  "CSS",
  "HTML",
  "API",
  "URL",
  "CSP",
  "WCAG",
  "PT",
  "QR",
  "OFL",
  "ARIA",
  "DOM",
  "SVG",
  // F4-02: «Preço, em euros, com IVA» (a etiqueta da folha) e a mensagem do cliente
  // sobre um corpo que não era JSON, agora que `src/lib/api/` também se varre.
  "IVA",
  // F4-05b: «Exportar CSV» (a spec obriga).
  "CSV",
  "JSON",
]);

/**
 * O texto que chega ao ecrã: nós de texto do JSX e cadeias entre aspas com
 * um espaço lá dentro (etiquetas, rótulos, mensagens). Identificadores e
 * nomes de classes ficam de fora, que é o que evita falsos positivos em
 * constantes como `DURACAO_MS`.
 */
export function textoVisivel(fonte: string): { linha: number; texto: string }[] {
  const encontrados: { linha: number; texto: string }[] = [];
  fonte.split("\n").forEach((linha, indice) => {
    for (const no of linha.matchAll(/>([^<>{}]+)</g)) {
      const texto = (no[1] ?? "").trim();
      if (texto.length > 0) encontrados.push({ linha: indice + 1, texto });
    }
    for (const cadeia of linha.matchAll(/"([^"\n]* [^"\n]*)"/g)) {
      const texto = cadeia[1] ?? "";
      if (texto.trim().length > 0) encontrados.push({ linha: indice + 1, texto });
    }
  });
  return encontrados;
}

function ficheirosDaInterface(): string[] {
  return [
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "components"), { extensoes: [".ts", ".tsx"] }),
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "demonstracao"), { extensoes: [".ts", ".tsx"] }),
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "pages"), { extensoes: [".ts", ".tsx"] }),
    // `src/lib/formato/` entra na F3-04: é lá que vive a tabela dos sete dias
    // e dos doze meses, dezanove palavras visíveis que não estão escritas em
    // mais lado nenhum (F3-04, 5.4 e 9, Q-05).
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "lib", "formato"), {
      extensoes: [".ts", ".tsx"],
    }),
    // `src/lib/api/` entra na F4-02: `gestao-ementa.ts` é sentinela (as frases dos
    // erros vivem nos ecrãs, mas um texto escrito ali por engano não pode passar
    // por «não encontrei nada»). O `gerado/` é do `npm run gerar-api` e fica de fora.
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "lib", "api"), {
      extensoes: [".ts", ".tsx"],
    }).filter((ficheiro) => !caminhoRelativo(ficheiro).startsWith("src/lib/api/gerado/")),
    // `src/lib/imagens/` entra na F3-05: a redução no browser (`reduzir.ts`)
    // e a deteção de formato (`formato.ts`) não deviam ter texto visível
    // nenhum — devolvem discriminantes para o ecrã traduzir — mas uma
    // mensagem de erro escrita ali por engano não pode passar por "não
    // encontrei nada" só porque ninguém mandou olhar para a pasta.
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "lib", "imagens"), {
      extensoes: [".ts", ".tsx"],
    }),
    // `src/lib/horario/` e `src/lib/ligacoes/` entram na F3-06a: é em
    // `nomes-e-textos.ts` que se escreve «Aberto até à meia-noite» e «Fechado ·
    // Abre na próxima quinta» por concatenação, e nenhuma outra varredura de
    // texto lá chegava (F3-06a, 9, Q-05).
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "lib", "horario"), {
      extensoes: [".ts", ".tsx"],
    }),
    ...listarFicheiros(join(RAIZ_FRONTEND, "src", "lib", "ligacoes"), {
      extensoes: [".ts", ".tsx"],
    }),
  ].filter((ficheiro) => !/\.test\.tsx?$/.test(ficheiro));
}

/**
 * As sentinelas das três tarefas juntas.
 *
 * Crescem com os ficheiros novos de propósito: sem a linha da F3-02, a
 * varredura de uma `src/pages/` vazia (ou inexistente) devolveria zero
 * ficheiros, encontraria zero violações e passaria. "Não consegui procurar"
 * a dar o mesmo resultado que "não encontrei" é a regra 10 do `CLAUDE.md`.
 *
 * A linha da F3-03 é mais estreita do que a da F3-02 e mais necessária: a
 * pasta `src/pages/publico/` **já existe**, por isso o guarda de "zero
 * ficheiros" nunca dispararia, e o cabeçalho e a Folha do WiFi podiam nascer
 * com texto por rever sem nenhuma varredura lhes tocar (F3-03, secção 10,
 * Q-05).
 */
const SENTINELAS = [
  ...COMPONENTES_DA_F3_01,
  ...FICHEIROS_DA_F3_02,
  ...FICHEIROS_DA_F3_03,
  ...FICHEIROS_DA_F3_04,
  ...FICHEIROS_DA_F3_05,
  ...FICHEIROS_DA_F3_06A,
  ...FICHEIROS_DA_F4_01,
  ...FICHEIROS_DA_F4_02,
  ...FICHEIROS_DA_F4_05A,
  ...FICHEIROS_DA_F4_03,
  ...FICHEIROS_DA_F4_04,
  ...FICHEIROS_DA_F4_05B,
];

/**
 * P-01, Menu (Tomás 2026-11-30): onde a palavra «ementa» chega ao ecrã.
 *
 * Mais larga do que o `textoVisivel`, porque «Ementa» sozinha (o `<h1>`, o
 * separador da gestão) não tem espaço e o `textoVisivel` não a via:
 *  - nós de texto do JSX com «ementa»;
 *  - cadeias (`"`, `'` ou `` ` ``) com um espaço e «ementa» lá dentro;
 *  - cadeias sem espaço com «Ementa» em maiúscula (um rótulo, nunca um
 *    caminho como `/gestao/ementa` nem um id como `lista-da-ementa`).
 * Ficam de fora os comentários e os `import`, que só falam de nomes internos.
 */
export function ementaVisivel(fonte: string): { linha: number; texto: string }[] {
  const encontrados: { linha: number; texto: string }[] = [];
  const limpa = semComentarios(fonte);

  // Nós de texto do JSX sobre o ficheiro inteiro, e não linha a linha: um
  // `<p>` com o texto na linha de baixo (o Prettier faz isto às frases
  // compridas) não tem `>` nem `<` na linha do texto.
  for (const no of limpa.matchAll(/>([^<>{}]+)</g)) {
    const bruto = no[1] ?? "";
    const texto = bruto.trim();
    if (!/\bementas?\b/i.test(texto)) continue;
    // Entre o `>` de um genérico (`Readonly<…>`, `=> x`) e o `<` seguinte há
    // código, não texto: `;`, `=` e `"` não aparecem no texto de um ecrã
    // (as aspas do ecrã são «»).
    if (/[;="]/.test(texto)) continue;
    const inicio = (no.index ?? 0) + 1 + bruto.indexOf(texto);
    encontrados.push({ linha: limpa.slice(0, inicio).split("\n").length, texto });
  }

  limpa.split("\n").forEach((linha, indice) => {
    const aparada = linha.trim();
    if (/^import\b/.test(aparada) || /\bfrom\s+["']/.test(aparada)) return;
    for (const cadeia of linha.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g)) {
      const texto = cadeia[1] ?? cadeia[2] ?? cadeia[3] ?? "";
      const comEspaco = /\s/.test(texto) && /\bementas?\b/i.test(texto);
      const rotulo = /\bEmentas?\b/.test(texto);
      if (comEspaco || rotulo) encontrados.push({ linha: indice + 1, texto });
    }
  });
  return encontrados.sort((um, outro) => um.linha - outro.linha);
}

/**
 * O código sem comentários, com as quebras de linha no sítio (os números de
 * linha continuam certos). Os comentários falam dos nomes internos e de
 * frases antigas, e um `>` de uma seta (`=>`) seguido de um `<` num comentário
 * parecia um nó de texto. O `//` só conta no início ou depois de espaço, para
 * um `https://` dentro de uma cadeia não ser tomado por comentário.
 */
function semComentarios(fonte: string): string {
  return fonte
    .replace(/\/\*[\s\S]*?\*\//g, (bloco) => bloco.replace(/[^\n]/g, " "))
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

/** O título do separador vive no encaminhamento, fora das pastas dos ecrãs. */
const FICHEIROS_DE_TEXTO_FORA_DOS_ECRAS = ["src/lib/rota.ts", "index.html"];

describe("texto visível em português de Portugal", () => {
  it("nenhuma palavra de outro português, nem gerúndio brasileiro", () => {
    const ficheiros = ficheirosDaInterface();
    exigirSentinelas(ficheiros, SENTINELAS, "textos em PT-PT");

    const violacoes: string[] = [];
    for (const ficheiro of ficheiros) {
      const relativo = caminhoRelativo(ficheiro);
      const fonte = lerTexto(ficheiro, relativo);

      fonte.split("\n").forEach((linha, indice) => {
        for (const palavra of PALAVRAS_DE_OUTRO_PORTUGUES) {
          // F4-03: «Arquivo» é o nome da secção dos eventos passados (um substantivo, o que o
          // dono diz: «o arquivo»), não o ficheiro do informático. A exceção é só dos ficheiros
          // dos eventos na gestão; no resto do código a palavra continua a ser recusada.
          const verificada =
            palavra === "arquivo" && ARQUIVO_E_UMA_SECCAO.has(relativo)
              ? linha.replace(FORMAS_DO_ARQUIVO_DA_SECCAO, "")
              : linha;
          if (new RegExp(`\\b${palavra}`, "i").test(verificada)) {
            violacoes.push(`${relativo}:${indice + 1} usa «${palavra}»`);
          }
        }
      });

      for (const { linha, texto } of textoVisivel(fonte)) {
        if (/\b(?:guardando|carregando|enviando|salvando|aguardando)\b/i.test(texto)) {
          violacoes.push(`${relativo}:${linha} usa gerúndio brasileiro em «${texto}»`);
        }
      }
    }

    expect(violacoes).toEqual([]);
  });

  it("nenhum «ementa» no texto visível: é «menu» (P-01, Menu (Tomás 2026-11-30))", () => {
    const ficheiros = ficheirosDaInterface();
    exigirSentinelas(ficheiros, SENTINELAS, "textos em PT-PT");
    const extra = FICHEIROS_DE_TEXTO_FORA_DOS_ECRAS.map((relativo) => {
      const absoluto = join(RAIZ_FRONTEND, relativo);
      // Regra 10: um ficheiro que desapareceu não pode passar por «sem ementa».
      expect(existsSync(absoluto), `guarda: ${relativo} não existe`).toBe(true);
      return absoluto;
    });

    const violacoes: string[] = [];
    for (const ficheiro of [...ficheiros, ...extra]) {
      const relativo = caminhoRelativo(ficheiro);
      for (const { linha, texto } of ementaVisivel(lerTexto(ficheiro, relativo))) {
        violacoes.push(`${relativo}:${linha} diz «ementa» em «${texto}» (agora é «menu»)`);
      }
    }

    expect(violacoes).toEqual([]);
  });

  it("nada de emojis, setas, reticências em três pontos nem etiquetas em maiúsculas", () => {
    const ficheiros = ficheirosDaInterface();
    exigirSentinelas(ficheiros, SENTINELAS, "textos em PT-PT");

    const violacoes: string[] = [];
    for (const ficheiro of ficheiros) {
      const relativo = caminhoRelativo(ficheiro);
      for (const { linha, texto } of textoVisivel(lerTexto(ficheiro, relativo))) {
        if (/\p{Extended_Pictographic}/u.test(texto)) {
          violacoes.push(`${relativo}:${linha} tem um emoji em «${texto}»`);
        }
        if (texto.includes("→") || texto.includes("->")) {
          violacoes.push(`${relativo}:${linha} tem uma seta em «${texto}»`);
        }
        if (texto.includes("...")) {
          violacoes.push(`${relativo}:${linha} usa três pontos em vez de «…» em «${texto}»`);
        }
        for (const palavra of texto.match(/\b[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{3,}\b/g) ?? []) {
          if (!SIGLAS_PERMITIDAS.has(palavra)) {
            violacoes.push(`${relativo}:${linha} tem «${palavra}» em maiúsculas`);
          }
        }
      }
    }

    expect(violacoes).toEqual([]);
  });

  it("o espaço antes do € é inquebrável", () => {
    const ficheiros = ficheirosDaInterface();
    exigirSentinelas(ficheiros, SENTINELAS, "textos em PT-PT");

    const violacoes: string[] = [];
    for (const ficheiro of ficheiros) {
      const relativo = caminhoRelativo(ficheiro);
      for (const { linha, texto } of textoVisivel(lerTexto(ficheiro, relativo))) {
        if (/\d[ \t]€/.test(texto)) {
          violacoes.push(
            `${relativo}:${linha} tem um espaço normal antes do € em «${texto}» ` +
              "(usa U+00A0, o espaço inquebrável)",
          );
        }
      }
    }

    expect(violacoes).toEqual([]);
  });
});

describe("autoteste do leitor de texto visível", () => {
  it("o leitor de «ementa» apanha o rótulo e o texto, e deixa os nomes internos", () => {
    const fonte = [
      'const T = { titulo: "Ementa", vazio: "Ainda não há ementa." };',
      "<h1>Ver a ementa</h1>",
      "const x = `Pesquisar na ementa`;",
      'const caminho = "/gestao/ementa";',
      'const id = "lista-da-ementa";',
      'import { Ementa } from "./Ementa";',
      "// a ementa toda, num comentário",
      "export function EmentaGestao() {}",
      "<Ementa aoVoltar={voltar} />",
      "<p>",
      "  Não há ementa hoje",
      "</p>",
      "/* um bloco que fala da",
      " * ementa toda */",
      "const seta = (a: number) => a > 1; // a ementa < b",
      'const conjunto: Readonly<Set<string>> = new Set(["/ementa"]); const x: Array<number>;',
    ].join("\n");

    const achados = ementaVisivel(fonte).map((achado) => achado.texto);

    expect(achados).toEqual([
      "Ementa",
      "Ainda não há ementa.",
      "Ver a ementa",
      "Pesquisar na ementa",
      "Não há ementa hoje",
    ]);
  });

  it("vê o texto do JSX e as cadeias de atributos, e ignora identificadores", () => {
    const fonte = [
      "const DURACAO_PADRAO_MS = 5000;",
      '<button aria-label="Fechar aviso">Guardar alterações</button>',
      '<p className="text-nota text-texto-suave">Preço: 6,50 €</p>',
    ].join("\n");

    const visivel = textoVisivel(fonte).map((achado) => achado.texto);

    expect(visivel).toContain("Guardar alterações");
    expect(visivel).toContain("Fechar aviso");
    expect(visivel).toContain("Preço: 6,50 €");
    expect(visivel.join(" "), "constantes em maiúsculas não são texto de ecrã").not.toContain(
      "DURACAO_PADRAO_MS",
    );
  });
});
