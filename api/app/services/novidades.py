"""Novidades: pedir o código, confirmar, cancelar e limpar (P-02, desenho 7).

O código nunca se guarda em claro, só o `hmac` (`codigo_hash`). O email da
pessoa nunca vai para os registos: o `str` de um `ErroDeEnvio` é só o nome
da classe. O nome nunca entra num email: é texto livre de um anónimo, e o
site enviaria spam com a reputação do domínio.

O relógio é injetado (`agora`), como em `app.services.limites`.
"""

from __future__ import annotations

import hmac
import logging
import math
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, and_, delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.config import obter_definicoes
from app.email import Enviador, ErroDeEnvio, Mensagem
from app.erros import ErroDaApi
from app.models.clientes import Cliente
from app.models.novidades import (
    TIPO_BOAS_VINDAS,
    TIPO_CODIGO,
    TIPO_CONFIRMACAO,
    InscricaoPendente,
    TentativaDeNovidades,
)
from app.schemas.novidades import (
    PedidoConfirmar,
    PedidoNovidades,
    RespostaConfirmar,
    RespostaNovidades,
)
from app.services.limites import hmac_com_etiqueta
from app.services.novidades_entrada import normalizar_email, validar_pedido
from app.services.sql import linhas_afetadas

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
#: total conta emails enviados, por isso o isco não conta para ele. As
#: boas-vindas nunca se recusam, por isso cada pendente vivo conta já no
#: total, como umas boas-vindas reservadas: códigos e boas-vindas ficam em
#: cerca de 50 por hora (revisão final, F2).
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

#: Confirmar (desenho 7.4). Cinco erros apagam o pendente: com seis dígitos
#: e cinco tentativas, adivinhar um código tem 5 hipóteses em 10^6.
CONFIRMACOES_POR_IP_POR_HORA = 30
TENTATIVAS_POR_CODIGO = 5
MENSAGEM_CODIGO_INVALIDO = (
    "Este código não serve. Confirma se o escreveste bem ou pede outro."
)
MENSAGEM_LIMITE_DE_CONFIRMACOES = (
    "Já tentaste confirmar muitas vezes. Tenta outra vez daqui a pouco."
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


def _falha_de_envio(erro: ErroDeEnvio, o_que: str) -> ErroDaApi:
    """`o_que` diz qual email falhou; nunca leva dados pessoais."""
    logger.warning("envio %s falhou: %s", o_que, erro)
    return ErroDaApi(503, "envio_de_email_falhou", MENSAGEM_ENVIO_FALHOU)


@dataclass(frozen=True)
class _Balde:
    filtro: ColumnElement[bool]
    limite: int
    janela: timedelta
    mensagem: str
    #: Conta também os pendentes vivos, como boas-vindas reservadas (F2).
    reserva_pendentes: bool = False


def _contar(sessao: Session, balde: _Balde, agora: datetime) -> int:
    total = sessao.scalar(
        select(func.count())
        .select_from(TentativaDeNovidades)
        .where(balde.filtro, TentativaDeNovidades.criada_em > agora - balde.janela)
    )
    if balde.reserva_pendentes:
        total = (total or 0) + (
            sessao.scalar(
                select(func.count())
                .select_from(InscricaoPendente)
                .where(InscricaoPendente.expira_em > agora)
            )
            or 0
        )
    return total or 0


def _espera(sessao: Session, balde: _Balde, agora: datetime) -> int:
    """Segundos até a primeira linha a deixar de contar.

    Uma tentativa deixa de contar quando sai da janela; um pendente
    reservado, quando expira (se for confirmado, a reserva vira umas
    boas-vindas, que contam a hora inteira).
    """
    candidatos: list[datetime] = []
    mais_antiga = sessao.scalar(
        select(func.min(TentativaDeNovidades.criada_em)).where(
            balde.filtro, TentativaDeNovidades.criada_em > agora - balde.janela
        )
    )
    if mais_antiga is not None:
        candidatos.append(mais_antiga + balde.janela)
    if balde.reserva_pendentes:
        primeira_a_expirar = sessao.scalar(
            select(func.min(InscricaoPendente.expira_em)).where(
                InscricaoPendente.expira_em > agora
            )
        )
        if primeira_a_expirar is not None:
            candidatos.append(primeira_a_expirar)
    if not candidatos:
        return 1
    return max(1, math.ceil((min(candidatos) - agora).total_seconds()))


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
        _Balde(
            total,
            EMAILS_POR_HORA,
            HORA,
            MENSAGEM_LIMITE_TOTAL,
            reserva_pendentes=True,
        ),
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


def _registar(
    sessao: Session,
    tipo: str,
    ip_hash: str,
    email_hash: str | None,
    baldes: list[_Balde],
    agora: datetime,
) -> None:
    """Leitura barata, `INSERT` + `commit`, recontagem: o padrão do ADR 0018.

    A recontagem apanha os pedidos concorrentes que entraram entre a leitura
    e o `INSERT`; a linha deste pedido fica gravada mesmo com o `429`.
    """
    _exigir_vaga(sessao, baldes, agora, depois=False)
    sessao.add(
        TentativaDeNovidades(
            tipo=tipo, ip_hash=ip_hash, email_hash=email_hash, criada_em=agora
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
        _registar(sessao, TIPO_CODIGO, ip_hash, None, _baldes(ip_hash, None), agora)
        return _RESPOSTA
    inscricao = validar_pedido(pedido)
    email_hash = hash_do_email(inscricao.email)
    _registar(
        sessao,
        TIPO_CODIGO,
        ip_hash,
        email_hash,
        _baldes(ip_hash, email_hash),
        agora,
    )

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
            raise _falha_de_envio(erro, "do «já inscrito»") from None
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
        raise _falha_de_envio(erro, "do código") from None
    return _RESPOSTA


def _codigo_invalido() -> ErroDaApi:
    """O mesmo `400`, byte a byte, para os quatro casos (desenho 7.4)."""
    return ErroDaApi(400, "codigo_invalido", MENSAGEM_CODIGO_INVALIDO)


def _baldes_da_confirmacao(ip_hash: str) -> list[_Balde]:
    return [
        _Balde(
            and_(
                TentativaDeNovidades.tipo == TIPO_CONFIRMACAO,
                TentativaDeNovidades.ip_hash == ip_hash,
            ),
            CONFIRMACOES_POR_IP_POR_HORA,
            HORA,
            MENSAGEM_LIMITE_DE_CONFIRMACOES,
        )
    ]


def confirmar(
    sessao: Session,
    pedido: PedidoConfirmar,
    ip_hash: str,
    enviador: Enviador,
    agora: datetime,
) -> RespostaConfirmar:
    email = normalizar_email(pedido.email)
    _registar(
        sessao,
        TIPO_CONFIRMACAO,
        ip_hash,
        None,
        _baldes_da_confirmacao(ip_hash),
        agora,
    )

    linha = sessao.execute(
        select(InscricaoPendente).where(
            InscricaoPendente.email == email,
            InscricaoPendente.expira_em > agora,
            InscricaoPendente.tentativas_falhadas < TENTATIVAS_POR_CODIGO,
        )
    ).scalar_one_or_none()
    if linha is None:
        raise _codigo_invalido()
    identificador = linha.id
    codigo_hash = linha.codigo_hash

    if not hmac.compare_digest(hash_do_codigo(pedido.codigo), codigo_hash):
        sessao.execute(
            update(InscricaoPendente)
            .where(
                InscricaoPendente.id == identificador,
                InscricaoPendente.tentativas_falhadas < TENTATIVAS_POR_CODIGO,
            )
            .values(tentativas_falhadas=InscricaoPendente.tentativas_falhadas + 1)
        )
        sessao.execute(
            delete(InscricaoPendente).where(
                InscricaoPendente.id == identificador,
                InscricaoPendente.tentativas_falhadas >= TENTATIVAS_POR_CODIGO,
            )
        )
        sessao.commit()
        raise _codigo_invalido()

    nome, telemovel = linha.nome, linha.telemovel
    versao_termos, consentimento_em = linha.versao_termos, linha.consentimento_em
    apagadas = linhas_afetadas(
        sessao.execute(
            delete(InscricaoPendente).where(
                InscricaoPendente.id == identificador,
                InscricaoPendente.codigo_hash == codigo_hash,
                InscricaoPendente.expira_em > agora,
                InscricaoPendente.tentativas_falhadas < TENTATIVAS_POR_CODIGO,
            )
        )
    )
    if apagadas == 0:
        sessao.commit()
        raise _codigo_invalido()

    if sessao.scalar(select(Cliente.id).where(Cliente.email == email)) is not None:
        sessao.commit()
        return RespostaConfirmar(estado="inscrito")

    token = secrets.token_urlsafe(32)
    sessao.add(
        Cliente(
            nome=nome,
            email=email,
            telemovel=telemovel,
            versao_termos=versao_termos,
            consentimento_em=consentimento_em,
            token_cancelar=token,
            criado_em=agora,
        )
    )
    sessao.add(
        TentativaDeNovidades(
            tipo=TIPO_BOAS_VINDAS,
            ip_hash=ip_hash,
            email_hash=hash_do_email(email),
            criada_em=agora,
        )
    )
    sessao.commit()

    try:
        enviador.enviar(
            Mensagem(
                para=email,
                assunto=ASSUNTO_DE_BOAS_VINDAS,
                corpo=CORPO_DE_BOAS_VINDAS.format(ligacao=ligacao_de_cancelar(token)),
            )
        )
    except ErroDeEnvio as erro:
        logger.warning("envio das boas-vindas falhou: %s", erro)
    return RespostaConfirmar(estado="inscrito")


def cancelar(sessao: Session, token: str) -> None:
    """Apaga o cliente com este token. Igual quer apague quer não (desenho 7.5).

    Um erro da BD sobe: é `500`, nunca `204`.
    """
    sessao.execute(delete(Cliente).where(Cliente.token_cancelar == token))
    sessao.commit()
