"""Inscrições por confirmar e contador de pedidos das novidades (P-02).

Estas duas tabelas guardam dados de passagem, e por isso **apagam-se**: os
pendentes assim que expiram (15 minutos) e as tentativas ao fim de 24 horas,
no `DELETE` preguiçoso que cada rota de novidades corre ao começar. É o
contrário de `tentativas_de_envio` (ADR 0018), que nunca se apaga porque
apagar lá devolvia quota a quem a gastou. Aqui a janela mais longa é de 24
horas, por isso uma linha com mais de 24 horas já não conta para limite
nenhum, e um `hmac` de um email continua a ser um dado pessoal
pseudonimizado: não há razão para o guardar para sempre.

Um pendente expirado nunca é válido, esteja ou não apagado: as consultas
filtram sempre `expira_em > agora`. O código nunca se guarda em claro, só o
`hmac` (`codigo_hash`).
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import CheckConstraint, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.tipos import DataHoraUTC, agora_utc

#: Os três tipos de pedido que contam para os limites (desenho, 7.3 e 7.4).
#: `boas_vindas` conta para o total por hora e nunca se recusa.
TIPO_CODIGO = "codigo"
TIPO_CONFIRMACAO = "confirmacao"
TIPO_BOAS_VINDAS = "boas_vindas"


class InscricaoPendente(Base):
    __tablename__ = "inscricoes_pendentes"
    __table_args__ = (
        CheckConstraint(
            "tentativas_falhadas >= 0", name="tentativas_falhadas_nao_negativas"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Já normalizado. Único: um segundo pedido substitui a linha.
    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True)
    nome: Mapped[str] = mapped_column(String(80), nullable=False)
    telemovel: Mapped[str | None] = mapped_column(String(9), nullable=True)
    versao_termos: Mapped[str] = mapped_column(String(20), nullable=False)
    consentimento_em: Mapped[datetime] = mapped_column(DataHoraUTC, nullable=False)
    codigo_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    tentativas_falhadas: Mapped[int] = mapped_column(
        nullable=False, default=0, server_default=text("0")
    )
    expira_em: Mapped[datetime] = mapped_column(DataHoraUTC, nullable=False)
    criada_em: Mapped[datetime] = mapped_column(
        DataHoraUTC,
        nullable=False,
        default=agora_utc,
        server_default=func.current_timestamp(),
    )


class TentativaDeNovidades(Base):
    __tablename__ = "tentativas_de_novidades"
    __table_args__ = (
        CheckConstraint(
            f"tipo IN ('{TIPO_CODIGO}', '{TIPO_CONFIRMACAO}', '{TIPO_BOAS_VINDAS}')",
            name="tipo_valido",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    tipo: Mapped[str] = mapped_column(String(12), nullable=False)
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    # `hmac` do email normalizado; nunca o email em claro.
    email_hash: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    criada_em: Mapped[datetime] = mapped_column(
        DataHoraUTC,
        nullable=False,
        default=agora_utc,
        server_default=func.current_timestamp(),
        index=True,
    )
