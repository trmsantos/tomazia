"""O cartaz do evento: guardar, retirar e apagar o ficheiro órfão — sem HTTP.

ADR 0028. O cartaz vive em `MEDIA_DIR`, na raiz, com o nome
`cartaz-<uuid4 hex>.webp` (`PADRAO_NOME_DO_CARTAZ`), e passa pelo pipeline
das fotos (`app.services.imagens.recodificar`) com o lado maior a
`LADO_MAIOR_DO_CARTAZ`. As rotas em `app/routers/gestao.py` leem o corpo e
entregam os bytes a este módulo.

## A ordem de escrita

**Ao guardar** (`PUT …/cartaz`): primeiro `recodificar`, sem tocar em
disco — uma imagem recusada é `400` e nada fica escrito. Depois lê-se o
nome antigo (`404` se o evento não existe) e escreve-se o ficheiro novo:
`.tmp-<uuid>` na mesma pasta e `os.replace` para o nome final, como em
`app.services.fotos._escrever_em_pendentes`, para nunca existir um ficheiro
meio escrito com o nome definitivo. Se o disco recusar, apaga-se o
temporário e responde-se `500 cartaz_nao_guardado`. Só então o `UPDATE`,
**condicional** ao nome antigo (`imagem IS :antigo`, que ao contrário de `=`
também apanha o `NULL`), a ler o `rowcount` — o padrão do `aprovar` das
fotos. Nada abre uma transação de escrita antes de o ficheiro existir: a
leitura do nome antigo não tranca a base de dados. Zero linhas quer dizer
que outro pedido mudou o cartaz ou eliminou o evento entretanto: apaga-se o
ficheiro novo e responde-se `409 cartaz_mudou` ou `404`, conforme o evento
ainda exista. Se o `UPDATE` ou o `commit` falharem, apaga-se o ficheiro novo
e o erro sobe tal como veio.

As versões pequenas (F3-12, ADR 0030; `app.services.versoes`) escrevem-se
em `MEDIA_DIR` logo a seguir ao ficheiro novo, antes do `UPDATE`, e
apagam-se com ele em qualquer das falhas acima. Uma falha a gerá-las ou a
gravá-las fica no registo e o cartaz é guardado na mesma: o frontend usa o
original.

**Só depois do `commit`** se apaga o ficheiro antigo (`apagar_se_orfao`), e
nunca o contrário: se falhar, o site já mostra o novo, e o antigo fica órfão
com um nome que ninguém conhece — regista-se e a resposta não muda. Ao
contrário do ADR 0022 (a foto de um terceiro), aqui um envio não se perde
por o antigo não se apagar.

**Ao retirar** (`DELETE …/cartaz`): o mesmo `UPDATE` condicional, para
`NULL`, sem ficheiro novo; o `commit`; e o antigo. Sem cartaz, devolve o
evento sem `UPDATE` nenhum.

**Ao eliminar o evento** (`app.services.eventos.eliminar_evento`): lê o
nome, `DELETE`, `commit`, e o antigo.

## O que se apaga

`apagar_se_orfao` só apaga um nome que bate **inteiro** com
`PADRAO_NOME_DO_CARTAZ` (`fullmatch`: o `$` do `match` aceitava um `\\n`
final), que nenhum evento usa (o «Duplicar» partilha o nome), dentro de
`MEDIA_DIR`, e que é um ficheiro regular — nunca uma ligação simbólica. Os
nomes importados do site antigo (`fados.jpg`) e as fotos da galeria
(`<32 hex>.webp`) nunca batem com o padrão, nem que alguém os ponha na
coluna por SQL.

Decidido que o nome é órfão, apagam-se também as suas versões
(`cartaz-<hex>-480.webp`, …), cada uma com a mesma guarda do original
(`_apagar_se_regular`: `lstat`, ficheiro regular, nunca uma ligação
simbólica) e o mesmo registo. Apagam-se mesmo que o original já não esteja
lá ou não se possa apagar: a decisão é sobre o nome, e uma versão sem
original ficava pública sem nada que a lembrasse. Não se usa
`versoes.apagar_versoes`, que faz `unlink` sem olhar para o tipo.

Regra 10 em todo o lado: «já não estava lá» (`FileNotFoundError`) e «não
consegui» (outro `OSError`) nunca dão o mesmo resultado — o primeiro é
silêncio, o segundo é um `registo.error` com o nome e o erro.
"""

from __future__ import annotations

import logging
import os
import re
import stat
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import obter_definicoes
from app.erros import ErroDaApi
from app.models.eventos import Evento
from app.schemas.gestao import EventoGestao
from app.services import imagens, versoes
from app.services.eventos import MENSAGEM_EVENTO_INEXISTENTE
from app.services.sql import linhas_afetadas

#: ADR 0028, decisão do Tomás de 2026-12-02.
LADO_MAIOR_DO_CARTAZ = 1600

#: ADR 0028. Usa-se sempre com `fullmatch`.
PADRAO_NOME_DO_CARTAZ = re.compile(r"^cartaz-[0-9a-f]{32}\.webp$")

#: `docs/ecras/F4-07.md`, 11.7 (dominio-bar). São a `mensagem` do envelope;
#: o frontend mapeia o `erro` para a sua frase.
MENSAGEM_CARTAZ_INVALIDO = "Não consegui usar esta imagem. Escolhe outra."
MENSAGEM_CARTAZ_DEMASIADO_GRANDE = (
    "Esta imagem é demasiado grande para o site. Escolhe outra."
)
MENSAGEM_CARTAZ_MUDOU = (
    "O cartaz deste evento mudou entretanto. Vê qual ficou e tenta outra vez."
)
MENSAGEM_CARTAZ_NAO_GUARDADO = (
    "Não consegui guardar o cartaz. Tenta outra vez daqui a pouco."
)
#: O `413` da rota do cartaz (11.7): não a das fotos, que diz «Tenta outra foto.».
MENSAGEM_CARTAZ_FICHEIRO_GRANDE_DEMAIS = (
    "O ficheiro é demasiado grande. O limite é de 8 MB. Escolhe outro."
)
#: O `411` da rota do cartaz. Não fixado em 11.7 (o frontend mostra a sua
#: frase a partir do `erro`); neutro, sem «foto», para não falar de outra coisa.
MENSAGEM_CARTAZ_TAMANHO_EM_FALTA = (
    "Não consegui perceber o tamanho deste envio. Tenta outra vez."
)

registo = logging.getLogger(__name__)


def _evento_inexistente() -> ErroDaApi:
    return ErroDaApi(404, "evento_inexistente", MENSAGEM_EVENTO_INEXISTENTE)


def _cartaz_mudou() -> ErroDaApi:
    return ErroDaApi(409, "cartaz_mudou", MENSAGEM_CARTAZ_MUDOU)


def _ler(sessao: Session, id_evento: int) -> EventoGestao | None:
    linha: Any = sessao.execute(
        select(
            Evento.id,
            Evento.titulo,
            Evento.inicio,
            Evento.descricao,
            Evento.imagem,
            Evento.publicado,
        ).where(Evento.id == id_evento)
    ).first()
    if linha is None:
        return None
    return EventoGestao(
        id=linha.id,
        titulo=linha.titulo,
        inicio=linha.inicio,
        descricao=linha.descricao,
        imagem=linha.imagem,
        publicado=linha.publicado,
    )


def _ler_ou_404(sessao: Session, id_evento: int) -> EventoGestao:
    evento = _ler(sessao, id_evento)
    if evento is None:
        raise _evento_inexistente()
    return evento


def _apagar_o_que_escrevi(caminho: Path) -> None:
    """Apaga um ficheiro que este pedido escreveu e não vai usar. Nunca levanta.

    Corre dentro de um `except`: uma falha aqui não pode tapar a causa
    original, que é o que sobe. Fica registada.
    """
    try:
        caminho.unlink()
    except FileNotFoundError:
        return
    except OSError as erro:
        registo.error(
            "Não consegui apagar %s, escrito por um envio de cartaz que falhou: %r",
            caminho.name,
            erro,
        )


def _escrever_em_media(conteudo: bytes) -> Path:
    """Escreve `conteudo` em `MEDIA_DIR/cartaz-<uuid>.webp`, de forma atómica.

    Um `OSError` em qualquer passo apaga o temporário e vira
    `500 cartaz_nao_guardado`.
    """
    pasta = obter_definicoes().media_dir
    destino = pasta / f"cartaz-{uuid.uuid4().hex}.webp"
    temporario = pasta / f".tmp-{uuid.uuid4().hex}"
    try:
        pasta.mkdir(parents=True, exist_ok=True)
        temporario.write_bytes(conteudo)
        os.replace(temporario, destino)
    except OSError as erro:
        _apagar_o_que_escrevi(temporario)
        registo.error("Não consegui escrever o cartaz %s: %r", destino.name, erro)
        raise ErroDaApi(
            500, "cartaz_nao_guardado", MENSAGEM_CARTAZ_NAO_GUARDADO
        ) from erro
    return destino


def _mudar_imagem(
    sessao: Session, id_evento: int, antigo: str | None, novo: str | None
) -> None:
    """O `UPDATE` condicional e o `commit`. Zero linhas: `404` ou `409`.

    Em qualquer falha deixa a sessão sem transação (`rollback`); quem chama
    só tem de apagar o ficheiro novo, se o houver.
    """
    try:
        alterados = linhas_afetadas(
            sessao.execute(
                update(Evento)
                .where(
                    Evento.id == id_evento, Evento.imagem.is_not_distinct_from(antigo)
                )
                .values(imagem=novo)
            )
        )
        if alterados == 0:
            sessao.rollback()
            if _ler(sessao, id_evento) is None:
                raise _evento_inexistente()
            raise _cartaz_mudou()
        sessao.commit()
    except ErroDaApi:
        raise
    except Exception:
        sessao.rollback()
        raise


def guardar_cartaz(sessao: Session, id_evento: int, conteudo: bytes) -> EventoGestao:
    """Recodifica, escreve, troca o nome na coluna e apaga o antigo órfão."""
    try:
        recodificada = imagens.recodificar(conteudo, lado_maior=LADO_MAIOR_DO_CARTAZ)
    except imagens.ImagemComDemasiadosPixeis as erro:
        raise ErroDaApi(
            400, "imagem_demasiado_grande", MENSAGEM_CARTAZ_DEMASIADO_GRANDE
        ) from erro
    except imagens.ImagemInvalida as erro:
        raise ErroDaApi(400, "imagem_invalida", MENSAGEM_CARTAZ_INVALIDO) from erro

    antigo = _ler_ou_404(sessao, id_evento).imagem
    novo = _escrever_em_media(recodificada)
    try:
        versoes.escrever_versoes(novo.parent, novo.name, recodificada)
        _mudar_imagem(sessao, id_evento, antigo, novo.name)
    except BaseException:
        _apagar_o_que_escrevi(novo)
        for erro_ao_apagar in versoes.apagar_versoes(novo.parent, novo.name):
            registo.error(
                "Não consegui apagar uma versão de %s, escrita por um envio de "
                "cartaz que falhou: %r",
                novo.name,
                erro_ao_apagar,
            )
        raise

    apagar_se_orfao(sessao, antigo)
    return _ler_ou_404(sessao, id_evento)


def retirar_cartaz(sessao: Session, id_evento: int) -> EventoGestao:
    """Põe a coluna a `NULL` e apaga o antigo órfão. Sem cartaz, não muda nada."""
    evento = _ler_ou_404(sessao, id_evento)
    antigo = evento.imagem
    if antigo is None:
        return evento

    _mudar_imagem(sessao, id_evento, antigo, None)

    apagar_se_orfao(sessao, antigo)
    return _ler_ou_404(sessao, id_evento)


def apagar_se_orfao(sessao: Session, nome: str | None) -> None:
    """Apaga `MEDIA_DIR/<nome>` se for um cartaz da app que nenhum evento usa.

    Chama-se **depois** do `commit`. Nunca levanta: o que não consegue,
    regista. Ver «O que se apaga» no docstring do módulo.
    """
    if nome is None or PADRAO_NOME_DO_CARTAZ.fullmatch(nome) is None:
        return

    try:
        em_uso = sessao.execute(
            select(func.count()).select_from(Evento).where(Evento.imagem == nome)
        ).scalar_one()
    except SQLAlchemyError as erro:
        # Não consegui contar não é o mesmo que ninguém o usar: fica.
        registo.error(
            "Não consegui ver se o cartaz %s ainda está em uso; fica: %r", nome, erro
        )
        return
    if em_uso > 0:
        return

    pasta = obter_definicoes().media_dir
    _apagar_se_regular(pasta / nome)
    # Depois do original e mesmo que ele já lá não estivesse: uma versão sem
    # original ficava pública sem nada que a lembrasse (F3-12, ADR 0030).
    for nome_da_versao in imagens.nomes_das_versoes(nome).values():
        _apagar_se_regular(pasta / nome_da_versao)


def _apagar_se_regular(caminho: Path) -> None:
    """`unlink` de `caminho` se for um ficheiro regular. Nunca levanta.

    Nunca uma ligação simbólica (`lstat`, não `stat`), nem outra coisa que
    não um ficheiro regular. Já não estar lá é silêncio; não conseguir ver
    ou apagar fica no registo (regra 10).
    """
    nome = caminho.name
    try:
        estado = os.lstat(caminho)
    except FileNotFoundError:
        return
    except OSError as erro:
        registo.error("Não consegui ver o cartaz órfão %s: %r", nome, erro)
        return
    if stat.S_ISLNK(estado.st_mode):
        registo.warning("O cartaz %s é uma ligação simbólica; não o apago.", nome)
        return
    if not stat.S_ISREG(estado.st_mode):
        registo.warning("O cartaz %s não é um ficheiro regular; não o apago.", nome)
        return

    try:
        caminho.unlink()
    except FileNotFoundError:
        return
    except OSError as erro:
        registo.error("Não consegui apagar o cartaz órfão %s: %r", nome, erro)
