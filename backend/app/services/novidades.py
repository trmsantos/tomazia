"""Pedir o código das novidades por email (P-02, desenho 7.3 e 7.11).

O código nunca se guarda em claro, só o `hmac` (`codigo_hash`). O email da
pessoa nunca vai para os registos: o `str` de um `ErroDeEnvio` é só o nome
da classe. O nome nunca entra num email: é texto livre de um anónimo, e o
site enviaria spam com a reputação do domínio.

O relógio é injetado (`agora`), como em `app.services.limites`.
"""

from __future__ import annotations

import logging
import math
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, and_, delete, func, or_, select
from sqlalchemy.orm import Session

from app.config import obter_definicoes
from app.email import Enviador, ErroDeEnvio, Mensagem
from app.erros import ErroDaApi
from app.models.clientes import Cliente
from app.models.novidades import (
    TIPO_BOAS_VINDAS,
    TIPO_CODIGO,
    InscricaoPendente,
    TentativaDeNovidades,
)
from app.schemas.novidades import PedidoNovidades, RespostaNovidades
from app.services.limites import hmac_com_etiqueta
from app.services.novidades_entrada import validar_pedido

logger = logging.getLogger(__name__)

ETIQUETA_DO_EMAIL = b"email.v1"
ETIQUETA_DO_CODIGO = b"codigo.v1"

VALIDADE_DO_CODIGO = timedelta(minutes=15)
RETENCAO_DAS_TENTATIVAS = timedelta(hours=24)

ASSUNTO_DO_CODIGO = "O teu código do Bar da Tomazia: {codigo}"
CORPO_DO_CODIGO = (
    "O teu código é {codigo}. Escreve-o no site do Bar da Tomazia para acabar "
    "a inscrição nas novidades. Serve durante 15 minutos. Se não foste tu que "
    "pediste, ignora este email: sem o código, ninguém fica inscrito com o "
    "teu endereço."
)
ASSUNTO_JA_INSCRITO = "Já estás inscrito nas novidades do Bar da Tomazia"
CORPO_JA_INSCRITO = (
    "Alguém pediu, no site do Bar da Tomazia, para inscrever este email nas "
    "novidades. Este email já está inscrito, por isso não precisas de fazer "
    "nada. Para deixares de receber novidades, abre: {ligacao}"
)
ASSUNTO_DE_BOAS_VINDAS = "Inscrição feita: novidades do Bar da Tomazia"
CORPO_DE_BOAS_VINDAS = (
    "Estás inscrito nas novidades do Bar da Tomazia. Para cancelar, em "
    "qualquer altura, abre: {ligacao}"
)
MENSAGEM_ENVIO_FALHOU = (
    "Não conseguimos enviar o email agora. Tenta outra vez daqui a pouco."
)

#: Limites do desenho 7.3. Decisão A do Tomás (4 de dezembro de 2026): o
#: total conta emails enviados, por isso o isco não conta para ele.
CODIGOS_POR_IP_POR_HORA = 20
CODIGOS_POR_EMAIL_POR_HORA = 3
CODIGOS_POR_EMAIL_POR_DIA = 6
EMAILS_POR_HORA = 50
HORA = timedelta(hours=1)
DIA = timedelta(hours=24)

MENSAGEM_LIMITE_DO_IP = (
    "Já foram pedidos muitos códigos a partir desta rede. "
    "Tenta outra vez daqui a pouco."
)
MENSAGEM_LIMITE_DO_EMAIL = "Já pediste vários códigos. Tenta outra vez daqui a pouco."
MENSAGEM_LIMITE_TOTAL = (
    "Estamos a receber muitos pedidos neste momento. Tenta outra vez daqui a pouco."
)

_RESPOSTA = RespostaNovidades(estado="codigo_enviado")


def hash_do_email(email: str) -> str:
    return hmac_com_etiqueta(ETIQUETA_DO_EMAIL, email)


def hash_do_codigo(codigo: str) -> str:
    return hmac_com_etiqueta(ETIQUETA_DO_CODIGO, codigo)


def ligacao_de_cancelar(token: str) -> str:
    """O token vai no fragmento: o browser não o envia ao servidor."""
    return f"{obter_definicoes().url_publica}/novidades/cancelar#{token}"


def limpar_expirados(sessao: Session, agora: datetime) -> None:
    sessao.execute(
        delete(InscricaoPendente).where(InscricaoPendente.expira_em <= agora)
    )
    sessao.execute(
        delete(TentativaDeNovidades).where(
            TentativaDeNovidades.criada_em <= agora - RETENCAO_DAS_TENTATIVAS
        )
    )
    sessao.commit()


def _falha_de_envio(erro: ErroDeEnvio) -> ErroDaApi:
    logger.warning("envio do código falhou: %s", erro)
    return ErroDaApi(503, "envio_de_email_falhou", MENSAGEM_ENVIO_FALHOU)


@dataclass(frozen=True)
class _Balde:
    filtro: ColumnElement[bool]
    limite: int
    janela: timedelta
    mensagem: str


def _contar(sessao: Session, balde: _Balde, agora: datetime) -> int:
    total = sessao.scalar(
        select(func.count())
        .select_from(TentativaDeNovidades)
        .where(balde.filtro, TentativaDeNovidades.criada_em > agora - balde.janela)
    )
    return total or 0


def _espera(sessao: Session, balde: _Balde, agora: datetime) -> int:
    """Segundos até a mais antiga, dentro da janela, a deixar de contar."""
    mais_antiga = sessao.scalar(
        select(func.min(TentativaDeNovidades.criada_em)).where(
            balde.filtro, TentativaDeNovidades.criada_em > agora - balde.janela
        )
    )
    if mais_antiga is None:
        return 1
    return max(1, math.ceil((mais_antiga + balde.janela - agora).total_seconds()))


def _baldes(ip_hash: str, email_hash: str | None) -> list[_Balde]:
    """Por ordem de desempate: email, IP, total. Sem `email_hash` (isco), só o IP."""
    do_ip = _Balde(
        and_(
            TentativaDeNovidades.tipo == TIPO_CODIGO,
            TentativaDeNovidades.ip_hash == ip_hash,
        ),
        CODIGOS_POR_IP_POR_HORA,
        HORA,
        MENSAGEM_LIMITE_DO_IP,
    )
    if email_hash is None:
        return [do_ip]
    do_email = and_(
        TentativaDeNovidades.tipo == TIPO_CODIGO,
        TentativaDeNovidades.email_hash == email_hash,
    )
    total = or_(
        and_(
            TentativaDeNovidades.tipo == TIPO_CODIGO,
            TentativaDeNovidades.email_hash.is_not(None),
        ),
        TentativaDeNovidades.tipo == TIPO_BOAS_VINDAS,
    )
    return [
        _Balde(do_email, CODIGOS_POR_EMAIL_POR_HORA, HORA, MENSAGEM_LIMITE_DO_EMAIL),
        _Balde(do_email, CODIGOS_POR_EMAIL_POR_DIA, DIA, MENSAGEM_LIMITE_DO_EMAIL),
        do_ip,
        _Balde(total, EMAILS_POR_HORA, HORA, MENSAGEM_LIMITE_TOTAL),
    ]


def _exigir_vaga(
    sessao: Session, baldes: list[_Balde], agora: datetime, *, depois: bool
) -> None:
    """`429` se algum balde está cheio (`>=` antes de gravar, `>` depois)."""
    pior: tuple[int, str] | None = None
    for balde in baldes:
        total = _contar(sessao, balde, agora)
        cheio = total > balde.limite if depois else total >= balde.limite
        if not cheio:
            continue
        espera = _espera(sessao, balde, agora)
        if pior is None or espera > pior[0]:
            pior = (espera, balde.mensagem)
    if pior is not None:
        segundos, mensagem = pior
        raise ErroDaApi(
            429,
            "limite_de_codigos_excedido",
            mensagem,
            extra={"segundos_em_falta": segundos},
            cabecalhos={"Retry-After": str(segundos)},
        )


def _registar_e_limitar(
    sessao: Session,
    ip_hash: str,
    email_hash: str | None,
    agora: datetime,
) -> None:
    """Leitura barata, `INSERT` + `commit`, recontagem: o padrão do ADR 0018."""
    baldes = _baldes(ip_hash, email_hash)
    _exigir_vaga(sessao, baldes, agora, depois=False)
    sessao.add(
        TentativaDeNovidades(
            tipo=TIPO_CODIGO, ip_hash=ip_hash, email_hash=email_hash, criada_em=agora
        )
    )
    sessao.commit()
    _exigir_vaga(sessao, baldes, agora, depois=True)


def pedir_codigo(
    sessao: Session,
    pedido: PedidoNovidades,
    ip_hash: str,
    enviador: Enviador,
    agora: datetime,
) -> RespostaNovidades:
    if pedido.website != "":
        _registar_e_limitar(sessao, ip_hash, None, agora)
        return _RESPOSTA
    inscricao = validar_pedido(pedido)
    _registar_e_limitar(sessao, ip_hash, hash_do_email(inscricao.email), agora)

    token = sessao.scalar(
        select(Cliente.token_cancelar).where(Cliente.email == inscricao.email)
    )
    if token is not None:
        mensagem = Mensagem(
            para=inscricao.email,
            assunto=ASSUNTO_JA_INSCRITO,
            corpo=CORPO_JA_INSCRITO.format(ligacao=ligacao_de_cancelar(token)),
        )
        try:
            enviador.enviar(mensagem)
        except ErroDeEnvio as erro:
            raise _falha_de_envio(erro) from None
        return _RESPOSTA

    codigo = f"{secrets.randbelow(10**6):06d}"
    codigo_hash = hash_do_codigo(codigo)
    sessao.execute(
        delete(InscricaoPendente).where(InscricaoPendente.email == inscricao.email)
    )
    pendente = InscricaoPendente(
        email=inscricao.email,
        nome=inscricao.nome,
        telemovel=inscricao.telemovel,
        versao_termos=inscricao.versao_termos,
        consentimento_em=agora,
        codigo_hash=codigo_hash,
        tentativas_falhadas=0,
        expira_em=agora + VALIDADE_DO_CODIGO,
    )
    sessao.add(pendente)
    sessao.flush()
    identificador = pendente.id
    sessao.commit()

    mensagem = Mensagem(
        para=inscricao.email,
        assunto=ASSUNTO_DO_CODIGO.format(codigo=codigo),
        corpo=CORPO_DO_CODIGO.format(codigo=codigo),
    )
    try:
        enviador.enviar(mensagem)
    except ErroDeEnvio as erro:
        sessao.execute(
            delete(InscricaoPendente).where(
                InscricaoPendente.id == identificador,
                InscricaoPendente.codigo_hash == codigo_hash,
            )
        )
        sessao.commit()
        raise _falha_de_envio(erro) from None
    return _RESPOSTA
