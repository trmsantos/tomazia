"""O teto do corpo no caminho do cartaz, antes da sessão (F4-07, ADR 0028).

O `LimiteDoCorpo` deixa de ter só isenções exatas: `^/gestao/eventos/[0-9]+/cartaz$`
passa a ter **teto de 8 MiB + 64 KiB (8 454 144), com contagem**, e não
isenção. A rota lê o corpo à mão, por isso um `PUT` sem sessão é `401` sem a
app ler um byte do corpo.

Duas partes, que ficam verdes em tarefas diferentes:

- **`TestMiddleware`** (Task 5): o `LimiteDoCorpo` sozinho, à volta de uma
  app de sonda que lê o corpo todo. Não depende de rota nenhuma.
- **`TestRotas`** (Task 6): a app real, com a rota.

Alguns testes daqui já passam hoje: são os que prendem o que **não** pode
mudar (outros caminhos continuam com 64 KiB, acima de 8 454 144 continua
`413`, a contagem continua ligada). Estão marcados «guarda» no docstring.
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from typing import TYPE_CHECKING, Any

import pytest
from starlette.exceptions import HTTPException

from tests import apoio_cartaz as ac
from tests.apoio_gestao import (
    CABECALHO_MUTACAO,
    ID_EVT_PUBLICADO,
    exigir_erro,
    fotografia,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

UM_MIB = 1024 * 1024
OITO_MIB = ac.LIMITE_DE_BYTES_DA_IMAGEM
TETO = ac.LIMITE_CONTENT_LENGTH_DA_IMAGEM
TROCO = 64 * 1024
FRONTEIRA = "fronteira-de-teste-do-cartaz"


def _pedacos(tamanho: int) -> list[bytes]:
    bloco = b"x" * TROCO
    pedacos = [bloco] * (tamanho // TROCO)
    resto = tamanho % TROCO
    if resto:
        pedacos.append(b"x" * resto)
    return pedacos


class _Espiao:
    """Um `receive` que entrega `pedacos` e conta quantos bytes a app pediu."""

    def __init__(self, pedacos: list[bytes]) -> None:
        self._por_enviar = list(pedacos)
        self.chamadas = 0
        self.bytes_entregues = 0

    async def __call__(self) -> dict[str, Any]:
        self.chamadas += 1
        if self._por_enviar:
            pedaco = self._por_enviar.pop(0)
            self.bytes_entregues += len(pedaco)
            return {
                "type": "http.request",
                "body": pedaco,
                "more_body": bool(self._por_enviar),
            }
        return {"type": "http.disconnect"}


def _chamar(
    app: Any,
    *,
    metodo: str,
    caminho: str,
    pedacos: list[bytes],
    cabecalhos: list[tuple[bytes, bytes]],
    raiz: str = "",
) -> tuple[int, dict[str, str], bytes, _Espiao]:
    enviados: list[dict[str, Any]] = []
    espiao = _Espiao(pedacos)

    async def enviar(mensagem: dict[str, Any]) -> None:
        enviados.append(mensagem)

    escopo = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": metodo,
        "scheme": "https",
        # Como o a2wsgi monta em produção: `path` = `SCRIPT_NAME` + `PATH_INFO`.
        "path": raiz + caminho,
        "raw_path": (raiz + caminho).encode(),
        "query_string": b"",
        "root_path": raiz,
        "headers": [(b"x-tomazia", b"1"), *cabecalhos],
        "client": ("192.0.2.10", 1234),
        "server": ("testserver", 443),
    }
    asyncio.run(app(escopo, espiao, enviar))
    inicio = next(m for m in enviados if m["type"] == "http.response.start")
    corpo = b"".join(
        m.get("body", b"") for m in enviados if m["type"] == "http.response.body"
    )
    cabs = {k.decode().lower(): v.decode() for k, v in inicio["headers"]}
    return int(inicio["status"]), cabs, corpo, espiao


# ---------------------------------------------------------------------------
# Task 5: o middleware sozinho.
# ---------------------------------------------------------------------------


class _AppQueLeTudo:
    """A app de sonda: lê o corpo até ao fim e responde `200` com os bytes lidos.

    Trata a `HTTPException` que o `receive` do middleware levanta ao passar o
    teto como a app real a trata (`app/erros.py`): com o estado dela.
    """

    def __init__(self) -> None:
        self.chamadas = 0

    async def __call__(self, escopo: Any, receber: Any, enviar: Any) -> None:
        self.chamadas += 1
        lidos = 0
        estado = 200
        try:
            while True:
                mensagem = await receber()
                if mensagem["type"] != "http.request":
                    break
                lidos += len(mensagem.get("body", b""))
                if not mensagem.get("more_body", False):
                    break
        except HTTPException as erro:
            estado = erro.status_code
        await enviar(
            {
                "type": "http.response.start",
                "status": estado,
                "headers": [(b"content-type", b"text/plain")],
            }
        )
        await enviar({"type": "http.response.body", "body": str(lidos).encode()})


def _middleware() -> tuple[Any, _AppQueLeTudo]:
    from app.limite_do_corpo import LimiteDoCorpo

    sonda = _AppQueLeTudo()
    return LimiteDoCorpo(sonda), sonda


def _pelo_middleware(
    caminho: str,
    tamanho: int,
    *,
    content_length: int | None,
    metodo: str = "PUT",
    raiz: str = "",
) -> tuple[int, bytes, _AppQueLeTudo]:
    app, sonda = _middleware()
    cabecalhos = (
        [(b"content-length", str(content_length).encode())]
        if content_length is not None
        else [(b"transfer-encoding", b"chunked")]
    )
    estado, _, corpo, _ = _chamar(
        app,
        metodo=metodo,
        caminho=caminho,
        pedacos=_pedacos(tamanho),
        cabecalhos=cabecalhos,
        raiz=raiz,
    )
    return estado, corpo, sonda


CAMINHO = "/gestao/eventos/1/cartaz"


class TestMiddleware:
    def test_8_mib_no_caminho_do_cartaz_passam_ate_a_app(self) -> None:
        estado, corpo, sonda = _pelo_middleware(
            CAMINHO, OITO_MIB, content_length=OITO_MIB
        )
        assert estado == 200, corpo
        assert int(corpo) == OITO_MIB
        assert sonda.chamadas == 1

    def test_com_o_prefixo_de_producao_tambem(self) -> None:
        estado, corpo, _ = _pelo_middleware(
            CAMINHO, OITO_MIB, content_length=OITO_MIB, raiz="/api"
        )
        assert estado == 200, corpo
        assert int(corpo) == OITO_MIB

    def test_exatamente_o_teto_passa(self) -> None:
        estado, corpo, _ = _pelo_middleware(CAMINHO, TETO, content_length=TETO)
        assert estado == 200, corpo
        assert int(corpo) == TETO

    def test_content_length_acima_do_teto_e_413_sem_chamar_a_app(self) -> None:
        """Guarda: já hoje é 413 (64 KiB); tem de continuar com o teto novo."""
        estado, corpo, sonda = _pelo_middleware(
            CAMINHO, TETO + 1, content_length=TETO + 1
        )
        assert estado == 413, corpo
        assert b"corpo_demasiado_grande" in corpo
        assert sonda.chamadas == 0

    def test_content_length_a_mentir_para_baixo_e_cortado_pela_contagem(self) -> None:
        """Guarda: diz 10 bytes, manda um a mais do que o teto."""
        estado, corpo, _ = _pelo_middleware(CAMINHO, TETO + 1, content_length=10)
        assert estado == 413, corpo

    def test_content_length_a_mentir_abaixo_do_teto_passa(self) -> None:
        """A contagem no caminho do cartaz é a 8 454 144, não a 64 KiB."""
        estado, corpo, _ = _pelo_middleware(CAMINHO, UM_MIB, content_length=10)
        assert estado == 200, corpo
        assert int(corpo) == UM_MIB

    def test_em_trocos_acima_do_teto_e_cortado(self) -> None:
        """Guarda: sem `Content-Length`, a contagem continua ligada."""
        estado, corpo, _ = _pelo_middleware(CAMINHO, TETO + 1, content_length=None)
        assert estado == 413, corpo

    def test_em_trocos_abaixo_do_teto_passa(self) -> None:
        estado, corpo, _ = _pelo_middleware(CAMINHO, UM_MIB, content_length=None)
        assert estado == 200, corpo
        assert int(corpo) == UM_MIB

    @pytest.mark.parametrize(
        "caminho",
        [
            "/gestao/eventos/1/cartaz/x",
            "/gestao/eventos/1/cartazes",
            "/gestao/eventos/a/cartaz",
            "/gestao/eventos/1/cartaz/",
            "//gestao/eventos/1/cartaz",
            "/gestao/eventos//cartaz",
            "/gestao/eventos/1/2/cartaz",
            "/gestao/eventos/1/cartaz\n",
            # Algarismos árabes-índicos: `\d` apanhava-os, `[0-9]` não.
            "/gestao/eventos/١٢/cartaz",
            "/gestao/categorias/1/cartaz",
            "/x/gestao/eventos/1/cartaz",
        ],
    )
    def test_outros_caminhos_mantem_os_64_kib(self, caminho: str) -> None:
        """Guarda: o padrão não apanha mais do que `/gestao/eventos/<n>/cartaz`."""
        tamanho = 100 * 1024
        estado, corpo, sonda = _pelo_middleware(
            caminho, tamanho, content_length=tamanho
        )
        assert estado == 413, (caminho, corpo)
        assert sonda.chamadas == 0

    @pytest.mark.parametrize(
        "caminho",
        [
            "/gestao/eventos/1/cartaz/x",
            "/gestao/eventos/1/cartazes",
            "/gestao/eventos/a/cartaz",
        ],
    )
    def test_outros_caminhos_mantem_os_64_kib_tambem_a_contar(
        self, caminho: str
    ) -> None:
        """Guarda: o `Content-Length` a mentir não compra o teto do cartaz."""
        estado, corpo, _ = _pelo_middleware(caminho, 100 * 1024, content_length=10)
        assert estado == 413, (caminho, corpo)

    def test_patch_do_evento_mantem_os_64_kib(self) -> None:
        """Guarda."""
        estado, corpo, sonda = _pelo_middleware(
            "/gestao/eventos/1", OITO_MIB, content_length=OITO_MIB, metodo="PATCH"
        )
        assert estado == 413, corpo
        assert sonda.chamadas == 0


# ---------------------------------------------------------------------------
# Task 6: a app real, com a rota.
# ---------------------------------------------------------------------------


def _cabecalhos_multipart(tamanho: int) -> list[tuple[bytes, bytes]]:
    return [
        (b"content-type", f"multipart/form-data; boundary={FRONTEIRA}".encode()),
        (b"content-length", str(tamanho).encode()),
    ]


class TestRotas:
    def test_controlo_uma_rota_sem_corpo_sem_sessao_nao_le_o_corpo(
        self, cliente: TestClient
    ) -> None:
        """Guarda do próprio espião: uma rota de gestão sem corpo dá 401 sem ler nada."""
        estado, _, corpo, espiao = _chamar(
            cliente.app,
            metodo="DELETE",
            caminho=f"/gestao/eventos/{ID_EVT_PUBLICADO}",
            pedacos=[b"x" * 100],
            cabecalhos=[(b"content-length", b"100")],
        )
        assert estado == 401, corpo
        assert espiao.bytes_entregues == 0

    def test_put_sem_sessao_com_8_mib_e_401_sem_ler_o_corpo(
        self, cliente: TestClient
    ) -> None:
        estado, cabecalhos, corpo, espiao = _chamar(
            cliente.app,
            metodo="PUT",
            caminho=ac.url_do_cartaz(ID_EVT_PUBLICADO),
            pedacos=_pedacos(OITO_MIB),
            cabecalhos=_cabecalhos_multipart(OITO_MIB),
        )
        assert estado == 401, corpo
        assert cabecalhos.get("cache-control") == "no-store"
        assert espiao.bytes_entregues == 0, (
            f"a app leu {espiao.bytes_entregues} bytes do corpo de quem não tem sessão"
        )

    def test_put_sem_sessao_com_o_prefixo_de_producao(
        self, cliente: TestClient
    ) -> None:
        estado, _, corpo, espiao = _chamar(
            cliente.app,
            metodo="PUT",
            caminho=ac.url_do_cartaz(ID_EVT_PUBLICADO),
            pedacos=_pedacos(OITO_MIB),
            cabecalhos=_cabecalhos_multipart(OITO_MIB),
            raiz="/api",
        )
        assert estado == 401, corpo
        assert espiao.bytes_entregues == 0

    def test_o_mesmo_corpo_no_patch_do_evento_e_413(self, cliente: TestClient) -> None:
        """Guarda."""
        estado, _, corpo, espiao = _chamar(
            cliente.app,
            metodo="PATCH",
            caminho=f"/gestao/eventos/{ID_EVT_PUBLICADO}",
            pedacos=_pedacos(OITO_MIB),
            cabecalhos=_cabecalhos_multipart(OITO_MIB),
        )
        assert estado == 413, corpo
        assert b"corpo_demasiado_grande" in corpo
        assert espiao.bytes_entregues == 0

    def test_com_sessao_acima_do_teto_e_413(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        """Guarda."""
        antes = fotografia(motor)
        resposta = gestao.put(
            ac.url_do_cartaz(ID_EVT_PUBLICADO),
            content=b"x" * (TETO + 1),
            headers={
                **CABECALHO_MUTACAO,
                "Content-Type": f"multipart/form-data; boundary={FRONTEIRA}",
            },
        )
        assert resposta.status_code == 413, resposta.text
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []

    def test_com_sessao_sem_content_length_e_411(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        cabecalho = (
            f"--{FRONTEIRA}\r\n"
            'Content-Disposition: form-data; name="ficheiro"; filename="c.png"\r\n'
            "Content-Type: image/png\r\n\r\n"
        ).encode()
        corpo = cabecalho + ac.png_do_cartaz() + f"\r\n--{FRONTEIRA}--\r\n".encode()

        def em_trocos() -> Iterator[bytes]:
            for inicio in range(0, len(corpo), 4096):
                yield corpo[inicio : inicio + 4096]

        antes = fotografia(motor)
        resposta = gestao.put(
            ac.url_do_cartaz(ID_EVT_PUBLICADO),
            content=em_trocos(),
            headers={
                **CABECALHO_MUTACAO,
                "Content-Type": f"multipart/form-data; boundary={FRONTEIRA}",
            },
        )
        assert "content-length" not in {k.lower() for k in resposta.request.headers}
        exigir_erro(resposta, 411, "tamanho_do_pedido_em_falta")
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []
