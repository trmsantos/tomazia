"""Pedir o código das novidades por email (P-02, desenho 7.3 e 7.11).

O código nunca se guarda em claro, só o `hmac` (`codigo_hash`). O email da
pessoa nunca vai para os registos: o `str` de um `ErroDeEnvio` é só o nome
da classe. O nome nunca entra num email: é texto livre de um anónimo, e o
site enviaria spam com a reputação do domínio.

O relógio é injetado (`agora`), como em `app.services.limites`.
"""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import obter_definicoes
from app.email import Enviador, ErroDeEnvio, Mensagem
from app.erros import ErroDaApi
from app.models.clientes import Cliente
from app.models.novidades import InscricaoPendente, TentativaDeNovidades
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


def pedir_codigo(
    sessao: Session,
    pedido: PedidoNovidades,
    agora: datetime,
    enviador: Enviador,
) -> RespostaNovidades:
    if pedido.website != "":
        return _RESPOSTA
    inscricao = validar_pedido(pedido)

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
