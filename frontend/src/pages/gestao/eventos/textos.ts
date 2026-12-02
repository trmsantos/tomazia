/**
 * O texto visível dos eventos na gestão, todo ele (F4-03, `docs/ecras/F4-03.md`, 16).
 *
 * PT-PT, maiúscula só no início, sem emojis, sem setas, reticências em `…`. Os ecrãs e os
 * testes pegam aqui, nunca em frases escritas à mão. «Tem a certeza?» é a única frase formal
 * (regra 6 do `CLAUDE.md`); o resto fala por «tu».
 *
 * Três frases de aviso existem em duas formas, de propósito: a que leva o título
 * («Publiquei «X». No site, pode levar um minuto a aparecer.») e o pedaço que lhe é comum
 * (`eventoPublicadoNoSite`, `eventoPublicadoSoTres`, `eventoNoArquivo`). A frase com título é
 * sempre construída a partir do pedaço, para as duas nunca discordarem.
 */

/** A primeira letra em minúscula: a data de uma frase («… para quinta-feira, 19 de novembro…»). */
function minuscula(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

/** Os pedaços de frase que mais de uma frase usa (uma só escrita de cada). */
const SITE_UM_MINUTO_A_APARECER = "No site, pode levar um minuto a aparecer.";
const SITE_UM_MINUTO_A_MUDAR = "No site, pode levar um minuto a mudar.";
const SITE_UM_MINUTO_A_DESAPARECER = "No site, pode levar um minuto a desaparecer.";
const SO_TRES = "o site só mostra os três primeiros eventos.";
const NO_ARQUIVO = "ficou no arquivo: a data já passou e o site não o mostra.";
const SEM_DATA = "Sem data, não se pode publicar. Abre o evento e escolhe uma.";

export const TEXTOS = {
  // --- A página -------------------------------------------------------------
  titulo: "Eventos",
  novoEvento: "Novo evento",
  proximos: "Próximos",
  rascunhos: "Rascunhos",
  arquivo: "Arquivo",
  linhaDosProximos: "O site mostra os três primeiros, por ordem de data.",
  linhaDosRascunhos: "Os rascunhos não aparecem no site.",
  divisoria: "O site só mostra os três eventos de cima. Os de baixo ficam à espera.",
  esconderOArquivo: "Esconder o arquivo",
  verOArquivo: (n: number): string => `Ver o arquivo (${String(n)})`,
  mostrarMais: (n: number): string => `Mostrar mais ${String(n)}`,

  // --- A linha --------------------------------------------------------------
  /** A linha da data de um rascunho sem data (4.4): é a própria frase, sem nota à parte. */
  semData: SEM_DATA,
  /** Igual a `semData`: o contrato de nomes tem as duas chaves, o ecrã desenha a frase uma vez. */
  notaSemData: SEM_DATA,
  notaPassada: "A data já passou. Se publicares, o evento vai para o arquivo.",
  notaHoje: "Hoje.",
  duplicar: "Duplicar",
  aDuplicar: "A duplicar…",
  /** «às 22:00», e «à 01:00» à uma da manhã: uma só função escreve a hora em todas as frases. */
  comHora: (hhmm: string): string => (hhmm.startsWith("01:") ? `à ${hhmm}` : `às ${hhmm}`),
  publicadoDe: (titulo: string): string => `Publicado, ${titulo}`,
  etiquetaPublicado: "Publicado",
  duplicarDe: (titulo: string): string => `Duplicar ${titulo}`,

  // --- Vazio e carregar -----------------------------------------------------
  vazioTitulo: "Ainda não há eventos.",
  vazioLinha: "Quando criares um, aparece aqui.",
  proximosVazios:
    "Não há eventos publicados para os próximos dias. O site não mostra a secção de eventos.",
  carregarTitulo: "Não consegui carregar os eventos.",
  carregarSemResposta: "Verifica a ligação e tenta outra vez.",
  carregarServidor: "O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  tentarOutraVez: "Tentar outra vez",
  aTentar: "A tentar…",
  /** Um aparelho sem a hora de Lisboa não escreve datas (regra 10: nunca uma data no fuso errado). */
  semLisboaTitulo: "Não consegui mostrar os eventos.",
  semLisboa:
    "Este aparelho não sabe que horas são em Lisboa, por isso não consigo escrever as datas. Tenta noutro aparelho.",

  // --- A folha de criar e de editar ----------------------------------------
  tituloCriar: "Novo evento",
  tituloEditar: "Editar evento",
  etiquetaTitulo: "Título",
  etiquetaDescricao: "Descrição (opcional)",
  etiquetaData: "Data",
  etiquetaHora: "Hora",
  contadorFaltam: (n: number): string => `Faltam ${String(n)} caracteres.`,
  contadorUm: "Falta 1 carácter.",
  contadorLimite: "Chegaste ao limite de 1000 caracteres.",
  avisoDeFuso: "A hora é a de Lisboa, mesmo que o telemóvel esteja noutro fuso.",
  ajudaMeiaNoite: "Depois da meia-noite conta como o dia seguinte.",
  /** Num evento já publicado: a data passada tira-o do site. */
  dataPassada: "Esta data já passou. O evento vai para o arquivo e não aparece no site.",
  /** Em «Novo evento» e num rascunho: ainda se pode escolher não publicar. */
  dataPassadaRascunho:
    "Esta data já passou. Se publicares, o evento vai para o arquivo e não aparece no site.",
  dataLonge: "Esta data é daqui a mais de um ano. Confirma o ano.",
  assimApareceTitulo: "Assim aparece no site.",
  legendaPublicado: "É assim que o site mostra este evento.",
  legendaRascunho: "Assim vai aparecer no site, quando o publicares.",
  /** F4-07 (ADR 0028): a frase antiga («…que não se pode mudar por aqui.») deixou de ser verdade. */
  temCartaz: "No site, o cartaz aparece no fim do cartão.",
  estadoRascunho: "Rascunho. Não aparece no site.",
  estadoPublicado: "Publicado. Para o despublicar, usa o interruptor da lista.",
  publicar: "Publicar",
  guardarRascunho: "Guardar rascunho",
  guardarAlteracoes: "Guardar alterações",
  aGuardar: "A guardar…",
  cancelar: "Cancelar",
  eliminarEvento: "Eliminar evento",

  // --- A folha de duplicar --------------------------------------------------
  tituloDuplicar: "Duplicar evento",
  tituloDoOriginal: (titulo: string): string => `«${titulo}»`,
  daquiASemanas: (n: number): string =>
    n === 1 ? "Daqui a 1 semana" : `Daqui a ${String(n)} semanas`,

  // --- A folha de eliminar --------------------------------------------------
  tituloEliminar: "Tem a certeza?",
  vaisEliminar: (titulo: string, data: string | null): string =>
    data === null
      ? `Vais eliminar «${titulo}», que ainda não tem data.`
      : `Vais eliminar «${titulo}» (${minuscula(data)}).`,
  eliminarAviso: "Se estiver publicado, deixa de aparecer no site. Não se pode desfazer.",
  eliminar: "Eliminar",
  aEliminar: "A eliminar…",

  // --- Erros de campo -------------------------------------------------------
  erroTituloVazio: "Escreve o título do evento.",
  erroTituloLongo: "O título tem no máximo 120 caracteres.",
  erroDescricaoLonga: "A descrição tem no máximo 1000 caracteres.",
  erroDataVazia: "Escolhe a data.",
  erroDataIncompleta: "A data não está completa.",
  erroDataInvalida: "Escolhe uma data válida.",
  erroHoraVazia: "Escolhe a hora.",
  erroHoraIncompleta: "A hora não está completa.",
  erroHoraInexistente:
    "Nessa noite os relógios avançam da 01:00 para as 02:00, e essa hora não existe. Escolhe outra.",
  erroPublicarSemData: "Para publicar, escolhe a data e a hora.",
  erro422Titulo: "O título não é válido.",
  erro422Descricao: "A descrição não é válida.",
  erro422Data: "Esta data não é válida.",
  erro422SemCampo: "Não consegui guardar. Confirma os campos e tenta outra vez.",
  corrigeOsCampos: "Corrige os campos assinalados.",

  // --- Avisos de sucesso ----------------------------------------------------
  eventoPublicadoNoSite: SITE_UM_MINUTO_A_APARECER,
  eventoPublicadoSoTres: SO_TRES,
  eventoNoArquivo: NO_ARQUIVO,
  publicadoNoSite: (titulo: string): string =>
    `Publiquei «${titulo}». ${SITE_UM_MINUTO_A_APARECER}`,
  publicadoSoTres: (titulo: string): string => `Publiquei «${titulo}», mas ${SO_TRES}`,
  publicadoNoArquivo: (titulo: string): string => `«${titulo}» ${NO_ARQUIVO}`,
  despublicadoDoSite: (titulo: string): string =>
    `«${titulo}» passou a rascunho. ${SITE_UM_MINUTO_A_DESAPARECER}`,
  rascunhoGuardado: "Rascunho guardado. Ainda não aparece no site.",
  eventoAtualizado: `Evento atualizado. ${SITE_UM_MINUTO_A_MUDAR}`,
  eventoAtualizadoSoTres: "Evento atualizado, mas o site só mostra os três primeiros eventos.",
  rascunhoAtualizado: "Rascunho atualizado.",
  rascunhoCriadoPara: (data: string): string => `Rascunho criado para ${minuscula(data)}.`,
  rascunhoCriadoSemData: "Rascunho criado, ainda sem data.",
  eventoEliminado: "Evento eliminado.",
  eventoEliminadoNoSite: `Evento eliminado. ${SITE_UM_MINUTO_A_DESAPARECER}`,
  eventoGuardadoSemResposta: "O evento ficou guardado. Atualizei a lista.",

  // --- Avisos de erro e «não sei» -------------------------------------------
  duplicarSemSaber:
    "Não sei se o rascunho ficou criado. Atualizei a lista: vê se já lá está antes de tentar outra vez.",
  duplicar422: "Não consegui duplicar este evento. Confirma a data dele e tenta outra vez.",
  duplicarServidor:
    "Não consegui duplicar. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  eliminarContinuaLa: "Não consegui eliminar o evento. Verifica a ligação e tenta outra vez.",
  eliminarSemSaber: "Não sei se o evento foi eliminado. Atualiza a lista para ver.",
  desfazer: "Desfazer",
  desfazerSemResposta: "Não consegui desfazer. Verifica a ligação e tenta outra vez.",
  desfazerServidor:
    "Não consegui desfazer. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  desfazerRascunhoFicou: "Não consegui desfazer. O rascunho ficou na lista.",
  semRespostaGuardar:
    "Não sei se as alterações ficaram guardadas. Volta a tocar no mesmo botão: guardar duas vezes dá o mesmo resultado.",
  semRespostaInterruptor:
    "Não sei se ficou guardado. Toca no interruptor outra vez: repetir dá o mesmo resultado.",
  criarNaoEncontrado: "Não encontrei o evento na lista. Podes tentar outra vez.",
  criarSemSaber: "Não sei se o evento ficou guardado. Verifica a ligação e atualiza a lista.",
  servidorGuardar:
    "Não consegui guardar. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  servidorEliminar:
    "Não consegui eliminar. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  jaNaoExiste: "Este evento já não existe. Atualizei a lista.",
  /** Um 422 `evento_sem_data` (outro telemóvel limpou a data): a mesma frase da linha sem data. */
  semDataCorrida: SEM_DATA,

  // --- A lista ficou velha --------------------------------------------------
  recarregarFalhou: "Guardei, mas não consegui atualizar a lista.",
  recarregarSemResposta: "Verifica a ligação e toca em Atualizar.",
  recarregarServidor: "O problema é nosso. Toca em Atualizar daqui a pouco.",
  atualizar: "Atualizar",

  // --- Sair com alterações por guardar --------------------------------------
  saidaTitulo: "Há alterações por guardar.",
  saidaLinha: "Se saíres agora, perdes o que escreveste.",
  saidaSair: "Sair sem guardar",
  saidaContinuar: "Continuar a editar",

  // --- O cartaz (F4-07, `docs/ecras/F4-07.md` 11; dominio-bar, 2026-12-02) --------------
  cartazTitulo: "Cartaz",
  semCartaz: "Sem cartaz.",
  escolherCartaz: "Escolher cartaz",
  escolherOutro: "Escolher outro",
  trocarCartaz: "Trocar cartaz",
  enviarCartaz: "Enviar cartaz",
  aEnviarCartaz: "A enviar…",
  retirarCartaz: "Retirar cartaz",
  aRetirarCartaz: "A retirar…",
  /** Larga o cartaz escolhido; o evento fica sem cartaz. Nada saiu do telemóvel: sem pergunta. */
  deixarSemCartaz: "Deixar sem cartaz",
  /** Larga o cartaz escolhido; fica o que já estava no site. */
  manterOAtual: "Manter o atual",
  altCartazAtual: "Cartaz atual",
  altCartazEscolhido: "Cartaz escolhido",
  corteDoCartaz: "É este o corte que o site mostra.",
  cartazVaiComOEvento: "O cartaz vai com o evento quando publicares ou guardares o rascunho.",
  aPrepararCartaz: "A preparar o cartaz…",
  demoraCartaz: "Pode demorar um pouco em imagens grandes.",
  cartazNaoSeMostra:
    "Não consegui mostrar o cartaz. Se a ligação estiver boa, o site também não o mostra: troca-o.",

  // Sucesso, dentro da secção: a forma longa num publicado nos Próximos, a curta no resto (6.4).
  cartazEnviado: `Cartaz enviado. ${SITE_UM_MINUTO_A_APARECER}`,
  cartazTrocado: `Cartaz trocado. ${SITE_UM_MINUTO_A_MUDAR}`,
  cartazRetirado: `Cartaz retirado. ${SITE_UM_MINUTO_A_DESAPARECER}`,
  cartazEnviadoCurto: "Cartaz enviado.",
  cartazTrocadoCurto: "Cartaz trocado.",
  cartazRetiradoCurto: "Cartaz retirado.",

  // Erros, ao editar (6.3): o `erro` do backend vira uma destas, nunca a `mensagem`.
  cartazNaoAbre: "Não consegui abrir esta imagem. Escolhe outra.",
  cartazInvalido: "Não consegui usar esta imagem. Escolhe outra.",
  cartazPixeisAMais: "Esta imagem é demasiado grande para o site. Escolhe outra.",
  cartazGrandeDemais: "O ficheiro é demasiado grande. O limite é de 8 MB. Escolhe outro.",
  cartazMudou: "O cartaz mudou entretanto, noutro aparelho. Vê qual ficou e tenta outra vez.",
  cartazSemResposta:
    "Não sei se o cartaz ficou guardado. Toca em Enviar cartaz outra vez: enviar duas vezes dá o mesmo resultado.",
  cartazServidor:
    "Não consegui guardar o cartaz. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  cartazNaoEnviado: "Não consegui enviar o cartaz. Tenta outra vez.",
  cartazPorEnviar: "Ainda não enviaste o cartaz. Envia-o, ou desiste dele, antes de guardar.",

  // A folha de retirar (7).
  retirarTitulo: "Tem a certeza?",
  vaisRetirar: (titulo: string): string =>
    `Vais retirar o cartaz de «${titulo}». Se o evento estiver publicado, o cartaz deixa de aparecer no site.`,
  retirarAviso: "Para o voltar a pôr, tens de o escolher outra vez.",
  retirarSemResposta:
    "Não sei se o cartaz foi retirado. Toca em Retirar cartaz outra vez: repetir dá o mesmo resultado.",
  retirarServidor:
    "Não consegui retirar o cartaz. O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",

  // Ao criar (8.4, 8.5): começam sempre por dizer que o evento ficou guardado.
  criadoCartazInvalido:
    "O evento ficou guardado, mas o cartaz não: não consegui usar esta imagem. Escolhe outra.",
  criadoCartazPixeis:
    "O evento ficou guardado, mas o cartaz não: esta imagem é demasiado grande para o site. Escolhe outra.",
  criadoCartazGrande:
    "O evento ficou guardado, mas o cartaz não: o ficheiro é demasiado grande. O limite é de 8 MB. Escolhe outro.",
  criadoCartazSemResposta:
    "O evento ficou guardado, mas não sei se o cartaz também. Toca em Enviar cartaz: enviar duas vezes dá o mesmo resultado.",
  criadoCartazFalhou:
    "O evento ficou guardado, mas o cartaz não. Toca em Enviar cartaz para tentar outra vez.",
  guardadoSemCartaz: "O evento ficou guardado, sem o cartaz. Abre-o para o juntar.",
  criarSemSaberCartaz:
    "Não sei se o evento ficou guardado. Verifica a ligação e atualiza a lista. Se ficou, o cartaz não foi com ele: abre-o depois para o juntar.",

  // Sair com um cartaz por enviar (9).
  saidaLinhaCartaz: "Se saíres agora, o cartaz que escolheste não fica guardado.",
  saidaLinhaTudo: "Se saíres agora, perdes o que escreveste e o cartaz que escolheste.",
} as const;

/** O `campo` de um 422 → a frase junto do campo (10.2). `evento_sem_data` tem a sua própria. */
export const ERRO_422_POR_CAMPO = {
  titulo: TEXTOS.erro422Titulo,
  inicio: TEXTOS.erro422Data,
  descricao: TEXTOS.erro422Descricao,
} as const;
