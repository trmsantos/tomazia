"""Fábrica da aplicação FastAPI.

As rotas definem-se sempre sem o prefixo `/api`; em produção o Passenger
passa-o em `SCRIPT_NAME`.

Em produção o a2wsgi (`passenger_wsgi.py`) monta esta app com
`ASGIMiddleware`, que **não corre o protocolo `lifespan`**: nada posto num
`lifespan` desta app chega a executar sob o Passenger. É por isso que a
validação da configuração (a chamada a `obter_definicoes()` abaixo) corre
diretamente em `criar_app()`, nunca num `lifespan`.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI

from app.config import obter_definicoes
from app.erros import registar_tratadores_de_erro
from app.limite_do_corpo import LimiteDoCorpo
from app.marca import GuardaXTomazia
from app.routers import auth, fotos, gestao, novidades, publico, saude
from app.schemas.erros import RespostaDeErro

#: Instante, em UTC, em que este *processo* importou `app.main` — não em
#: que um pedido chegou, nem em que `criar_app()` correu. É calculado uma
#: única vez, à importação do módulo, precisamente para ser uma
#: propriedade do processo: o `esperar-versao.sh` da F1-04 só pode provar
#: que o Passenger já arrancou código novo (e não um processo velho a
#: responder com um `VERSION` novo) se este valor não mudar entre pedidos
#: nem entre chamadas a `criar_app()` no mesmo processo — e se fosse
#: recalculado em qualquer um dos dois, deixaria de o ser.
#:
#: É `str`, não `datetime`: queremos controlar o formato exato que sai pela
#: rede, sem depender de como o Pydantic serializa um `datetime` (que pode
#: incluir microssegundos). Formatamos nós próprios como
#: `%Y-%m-%dT%H:%M:%SZ` — sem frações de segundo — porque é esse o formato
#: que `jq`'s `fromdateiso8601` (e `strptime` em shell) exige para o
#: conseguir comparar com outro instante.
ARRANCADO_EM: str = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


REF_RESPOSTA_DE_ERRO = "#/components/schemas/RespostaDeErro"
DESCRICAO_DO_422 = (
    "Corpo ou parâmetros inválidos: `erro` é `dados_invalidos` e `campo` "
    "diz qual o campo do corpo, quando se sabe."
)


def _reescrever_422(esquema: dict[str, Any]) -> None:
    """Todos os `422` passam a ser o envelope da app, não o `detail` do FastAPI.

    O FastAPI documenta cada validação como `HTTPValidationError`
    (`{"detail": [...]}`), mas `app/erros.py` devolve `{erro, mensagem,
    campo}`. Quem gera tipos a partir do esquema lia `detail` e
    encontrava `undefined`. É global, não rota a rota: uma rota nova
    com parâmetros herda a correção sem ninguém se lembrar dela.
    """
    componentes: dict[str, Any] = esquema.setdefault("components", {}).setdefault(
        "schemas", {}
    )
    if "RespostaDeErro" not in componentes:
        componentes["RespostaDeErro"] = RespostaDeErro.model_json_schema()
    for item in esquema.get("paths", {}).values():
        for operacao in item.values():
            if not isinstance(operacao, dict):
                continue
            respostas = operacao.get("responses", {})
            if "422" in respostas:
                antiga = respostas["422"]
                descricao = antiga.get("description")
                # Só o `content` muda. A descrição do FastAPI ("Validation
                # Error") é a única que se substitui: as que a rota escreveu
                # (`categoria_inexistente` com `campo`...) ficam.
                if not descricao or descricao == "Validation Error":
                    descricao = DESCRICAO_DO_422
                antiga["description"] = descricao
                antiga["content"] = {
                    "application/json": {"schema": {"$ref": REF_RESPOSTA_DE_ERRO}}
                }
    componentes.pop("HTTPValidationError", None)
    componentes.pop("ValidationError", None)


def _openapi_da_app(aplicacao: FastAPI) -> Any:
    """Troca o `aplicacao.openapi` para reescrever os `422` uma vez."""
    gerar = aplicacao.openapi

    def openapi() -> dict[str, Any]:
        em_cache = aplicacao.openapi_schema is not None
        esquema = gerar()
        if not em_cache:
            _reescrever_422(esquema)
        return esquema

    return openapi


def criar_app() -> FastAPI:
    # Força a validação das definições a correr no arranque: é aqui que o
    # `model_validator` de `Definicoes` rejeita um `SEGREDO_SESSAO` inseguro
    # em produção. Sem isto, a guarda nunca é exercitada sob o Passenger.
    definicoes = obter_definicoes()

    if definicoes.ambiente == "producao":
        # Os três, não só o `/docs`: o `/redoc` serve o mesmo conteúdo, e o
        # `/openapi.json` publicaria o mapa completo da superfície de
        # gestão (`/gestao/*`, `/auth/*`, esquemas de entrada) a quem não
        # tem sessão nenhuma.
        aplicacao = FastAPI(
            title="Bar da Tomazia — API",
            docs_url=None,
            redoc_url=None,
            openapi_url=None,
        )
    else:
        aplicacao = FastAPI(title="Bar da Tomazia — API")

    # Não recalcula `ARRANCADO_EM`: só copia a constante do processo para o
    # `state` desta app, para a rota de `/health` a conseguir ler sem um
    # import circular com este módulo. `criar_app()` pode correr mais do
    # que uma vez no mesmo processo (os testes fazem-no); o valor copiado
    # é sempre o mesmo porque a constante já estava calculada antes.
    aplicacao.state.arrancado_em = ARRANCADO_EM

    # Middleware sobre o método, não `Depends` por rota (S-06): aplica-se a
    # qualquer pedido, incluindo rotas acrescentadas depois deste ponto.
    aplicacao.add_middleware(GuardaXTomazia)
    # Depois do guarda, para ficar por fora dele: o teto do corpo corre
    # primeiro, antes de qualquer outra coisa tocar no pedido.
    aplicacao.add_middleware(LimiteDoCorpo)
    registar_tratadores_de_erro(aplicacao)
    aplicacao.openapi = _openapi_da_app(aplicacao)  # type: ignore[method-assign]

    aplicacao.include_router(saude.router)
    aplicacao.include_router(publico.router)
    aplicacao.include_router(fotos.router)
    aplicacao.include_router(novidades.router)
    aplicacao.include_router(auth.router)
    aplicacao.include_router(gestao.router, prefix="/gestao", tags=["gestao"])
    return aplicacao


app = criar_app()
