"""`PUT` e `DELETE /gestao/eventos/{id}/cartaz` (F4-07, ADR 0028).

O comportamento das duas rotas novas. A segurança (o que não é imagem, os
metadados, os píxeis, o corpo antes da sessão, o que se apaga e as falhas de
disco) vive em `tests/seguranca/test_cartaz_*.py`.

Contrato (ADR 0028 e o «Mapa de ficheiros» do plano):

- `PUT`, `multipart/form-data` com o campo `ficheiro`: `200` com o
  `EventoGestao` e a `imagem` nova, `cartaz-<32 hex>.webp`, em `MEDIA_DIR`,
  WebP com lado maior 1600; ignora o nome e o `Content-Type` do cliente;
- `DELETE`: `200` com `imagem: null`, idempotente;
- o antigo `cartaz-…` apaga-se depois do `commit`; um nome importado nunca;
- `404 evento_inexistente`, `409 cartaz_mudou`, `422 dados_invalidos`,
  `413` com mensagem própria.

Cada teste corre duas vezes, `[modelos]` e `[migracao]`.
"""

from __future__ import annotations

import io
from typing import TYPE_CHECKING, Any

from PIL import Image

from tests import apoio_cartaz as ac
from tests import apoio_fotos
from tests.apoio_gestao import (
    CABECALHO_MUTACAO,
    CAMPOS_DO_EVENTO,
    ID_EVT_PUBLICADO,
    ID_EVT_RASCUNHO_SEM_DATA,
    exigir_erro,
    fotografia,
)

if TYPE_CHECKING:
    import pytest
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

#: O nome que o cenário dá ao evento publicado: um nome importado do site
#: antigo, que não bate com o padrão dos cartazes da app.
NOME_IMPORTADO_DO_CENARIO = "cartaz.webp"


def _enviar_ok(cliente: TestClient, id_evento: int, **kwargs: Any) -> dict[str, Any]:
    conteudo = kwargs.pop("conteudo", None) or ac.png_do_cartaz()
    resposta = ac.enviar_cartaz(cliente, id_evento, conteudo, **kwargs)
    assert resposta.status_code == 200, resposta.text
    corpo: dict[str, Any] = resposta.json()
    return corpo


class TestEnviar:
    def test_png_3000x2000_fica_webp_de_1600_e_aparece_no_publico(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        """A metade backend do «Feito quando»."""
        resposta = ac.enviar_cartaz(
            gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz(3000, 2000)
        )
        assert resposta.status_code == 200, resposta.text
        corpo = resposta.json()
        assert set(corpo) == CAMPOS_DO_EVENTO
        assert corpo["id"] == ID_EVT_PUBLICADO
        nome = corpo["imagem"]
        assert isinstance(nome, str) and ac.PADRAO_NOME_DO_CARTAZ.match(nome), nome
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == nome

        guardado = ac.pasta_media() / nome
        conteudo = guardado.read_bytes()
        assert ac.e_webp(conteudo), conteudo[:16]
        with Image.open(io.BytesIO(conteudo)) as imagem:
            assert imagem.format == "WEBP"
            assert max(imagem.size) == ac.LADO_MAIOR_DO_CARTAZ, imagem.size
            assert imagem.size[0] > imagem.size[1], "a proporção não se mantém"
        assert ac.temporarios_em_media() == []

        publico = gestao.get("/eventos")
        assert publico.status_code == 200, publico.text
        imagens = {e["id"]: e["imagem"] for e in publico.json()["eventos"]}
        assert imagens.get(ID_EVT_PUBLICADO) == nome

    def test_imagem_pequena_nao_e_ampliada(self, gestao: TestClient) -> None:
        corpo = _enviar_ok(
            gestao, ID_EVT_PUBLICADO, conteudo=apoio_fotos.jpeg_valido(400, 300)
        )
        with Image.open(ac.pasta_media() / corpo["imagem"]) as imagem:
            assert imagem.size == (400, 300)

    def test_tambem_num_rascunho_sem_data(self, gestao: TestClient) -> None:
        """ADR 0028: um rascunho também guarda o cartaz em `media/`."""
        corpo = _enviar_ok(gestao, ID_EVT_RASCUNHO_SEM_DATA)
        assert ac.PADRAO_NOME_DO_CARTAZ.match(corpo["imagem"])
        assert corpo["publicado"] is False
        assert (ac.pasta_media() / corpo["imagem"]).is_file()

    def test_o_nome_e_o_content_type_do_cliente_nao_mudam_nada(
        self, gestao: TestClient
    ) -> None:
        corpo = _enviar_ok(
            gestao,
            ID_EVT_PUBLICADO,
            nome_ficheiro="x.php",
            tipo_mime="application/x-php",
        )
        nome = corpo["imagem"]
        assert ac.PADRAO_NOME_DO_CARTAZ.match(nome), nome
        assert nome.endswith(".webp")
        assert ac.e_webp((ac.pasta_media() / nome).read_bytes())
        assert not any(n.endswith(".php") for n in ac.listar_media())

    def test_aceita_jpeg_png_e_webp(self, gestao: TestClient) -> None:
        for conteudo in (
            apoio_fotos.jpeg_valido(),
            apoio_fotos.png_valido(),
            apoio_fotos.webp_valido(),
        ):
            corpo = _enviar_ok(gestao, ID_EVT_PUBLICADO, conteudo=conteudo)
            assert ac.PADRAO_NOME_DO_CARTAZ.match(corpo["imagem"])

    def test_resposta_sem_cache(self, gestao: TestClient) -> None:
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())
        assert resposta.status_code == 200, resposta.text
        assert resposta.headers.get("cache-control") == "no-store"


class TestTrocar:
    def test_nome_novo_e_o_antigo_desaparece(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        primeiro = _enviar_ok(gestao, ID_EVT_PUBLICADO)["imagem"]
        assert ac.cartazes_em_media() == [primeiro]

        resposta = ac.enviar_cartaz(
            gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz(cor=(200, 10, 10))
        )
        assert resposta.status_code == 200, resposta.text
        assert resposta.headers.get("cache-control") == "no-store"
        segundo = resposta.json()["imagem"]

        assert segundo != primeiro
        assert ac.PADRAO_NOME_DO_CARTAZ.match(segundo)
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == segundo
        assert ac.cartazes_em_media() == [segundo], (
            "o `cartaz-…` antigo, que mais nenhum evento usa, tinha de ser apagado"
        )
        assert ac.temporarios_em_media() == []

    def test_trocar_o_nome_importado_nao_o_apaga(self, gestao: TestClient) -> None:
        """Os ficheiros do site antigo ficam (Tomás, 2026-12-02)."""
        ac.semear_ficheiro_em_media(NOME_IMPORTADO_DO_CENARIO)
        _enviar_ok(gestao, ID_EVT_PUBLICADO)
        assert (ac.pasta_media() / NOME_IMPORTADO_DO_CENARIO).read_bytes() == (
            ac.BYTES_FALSOS
        )


class TestRetirar:
    def test_fica_null_e_o_ficheiro_desaparece(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        nome = _enviar_ok(gestao, ID_EVT_PUBLICADO)["imagem"]

        resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)
        assert resposta.status_code == 200, resposta.text
        assert resposta.headers.get("cache-control") == "no-store"
        corpo = resposta.json()
        assert set(corpo) == CAMPOS_DO_EVENTO
        assert corpo["id"] == ID_EVT_PUBLICADO
        assert corpo["imagem"] is None
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) is None
        assert not (ac.pasta_media() / nome).exists()
        assert ac.cartazes_em_media() == []

    def test_retirar_outra_vez_e_200_igual(self, gestao: TestClient) -> None:
        _enviar_ok(gestao, ID_EVT_PUBLICADO)
        primeira = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)
        segunda = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)
        assert primeira.status_code == 200, primeira.text
        assert segunda.status_code == 200, segunda.text
        assert segunda.json() == primeira.json()

    def test_sem_cartaz_nenhum_e_200(self, gestao: TestClient, motor: Engine) -> None:
        antes = fotografia(motor)
        resposta = ac.retirar_cartaz(gestao, ID_EVT_RASCUNHO_SEM_DATA)
        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["imagem"] is None
        assert fotografia(motor) == antes

    def test_retirar_o_nome_importado_poe_null_mas_deixa_o_ficheiro(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        ac.semear_ficheiro_em_media(NOME_IMPORTADO_DO_CENARIO)
        resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)
        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["imagem"] is None
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) is None
        assert (ac.pasta_media() / NOME_IMPORTADO_DO_CENARIO).is_file()


class TestEventoInexistente:
    def test_put_e_404_e_nada_escrito(self, gestao: TestClient, motor: Engine) -> None:
        antes_bd = fotografia(motor)
        antes_disco = ac.listar_media()
        resposta = ac.enviar_cartaz(gestao, 999, ac.png_do_cartaz())
        exigir_erro(resposta, 404, "evento_inexistente")
        assert fotografia(motor) == antes_bd
        assert ac.listar_media() == antes_disco

    def test_delete_e_404_e_nada_muda(self, gestao: TestClient, motor: Engine) -> None:
        antes_bd = fotografia(motor)
        antes_disco = ac.listar_media()
        resposta = ac.retirar_cartaz(gestao, 999)
        exigir_erro(resposta, 404, "evento_inexistente")
        assert fotografia(motor) == antes_bd
        assert ac.listar_media() == antes_disco


class TestDadosInvalidos:
    def test_sem_o_campo_ficheiro_e_422(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        antes = fotografia(motor)
        resposta = gestao.put(
            ac.url_do_cartaz(ID_EVT_PUBLICADO),
            files={"outro": ("cartaz.png", ac.png_do_cartaz(), "image/png")},
            headers=CABECALHO_MUTACAO,
        )
        exigir_erro(resposta, 422, "dados_invalidos")
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []

    def test_ficheiro_como_texto_e_422(self, gestao: TestClient, motor: Engine) -> None:
        antes = fotografia(motor)
        # O `files=` com outro campo obriga o `httpx` a mandar multipart; o
        # `ficheiro` vai como campo de texto, não como ficheiro.
        resposta = gestao.put(
            ac.url_do_cartaz(ID_EVT_PUBLICADO),
            data={ac.CAMPO_FICHEIRO: "isto-e-texto"},
            files={"outro": ("a.txt", b"x", "text/plain")},
            headers=CABECALHO_MUTACAO,
        )
        exigir_erro(resposta, 422, "dados_invalidos")
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []

    def test_patch_com_imagem_continua_422(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        antes = fotografia(motor)
        resposta = gestao.patch(
            f"/gestao/eventos/{ID_EVT_PUBLICADO}",
            json={"imagem": ac.nome_de_cartaz_falso(1)},
            headers=CABECALHO_MUTACAO,
        )
        exigir_erro(resposta, 422, "dados_invalidos", campo="imagem")
        assert fotografia(motor) == antes

    def test_ficheiro_acima_de_8_mib_e_413_com_a_mensagem_do_cartaz(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        """O `413` do cartaz não usa a mensagem das fotos («… Tenta outra foto.»)."""
        conteudo = b"\xff" * (ac.LIMITE_DE_BYTES_DA_IMAGEM + 1)
        antes = fotografia(motor)
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, conteudo)
        corpo = exigir_erro(resposta, 413, "ficheiro_grande_demais")
        assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_FICHEIRO_GRANDE_DEMAIS
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []

    def test_sem_x_tomazia_e_403(self, gestao: TestClient, motor: Engine) -> None:
        antes = fotografia(motor)
        resposta = ac.enviar_cartaz(
            gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz(), cabecalhos={}
        )
        assert resposta.status_code == 403, resposta.text
        assert fotografia(motor) == antes
        resposta = gestao.delete(ac.url_do_cartaz(ID_EVT_PUBLICADO))
        assert resposta.status_code == 403, resposta.text
        assert fotografia(motor) == antes

    def test_sem_sessao_e_401(
        self, cliente_sem_sessao_com_ementa: TestClient, motor: Engine
    ) -> None:
        antes = fotografia(motor)
        resposta = ac.enviar_cartaz(
            cliente_sem_sessao_com_ementa, ID_EVT_PUBLICADO, ac.png_do_cartaz()
        )
        assert resposta.status_code == 401, resposta.text
        resposta = ac.retirar_cartaz(cliente_sem_sessao_com_ementa, ID_EVT_PUBLICADO)
        assert resposta.status_code == 401, resposta.text
        assert fotografia(motor) == antes
        assert ac.cartazes_em_media() == []


class TestCorrida:
    """`UPDATE … WHERE imagem IS :antigo`, com o `rowcount` lido (ADR 0028, passo 3).

    "Outro pedido" escreve na linha **depois** de o ficheiro novo estar no
    disco e **antes** do `UPDATE` deste: o gancho é o `os.replace` da escrita
    atómica (o mesmo de `test_moderacao_e_atomica_sob_corrida.py`).
    """

    def test_a_imagem_mudou_entretanto_e_409_e_o_novo_nao_fica(
        self, gestao: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        def outro_pedido() -> None:
            ac.executar_sql_a_parte(
                motor,
                "UPDATE eventos SET imagem = :nome WHERE id = :id",
                nome="outro.webp",
                id=ID_EVT_PUBLICADO,
            )

        chamadas = ac.substituir_os_replace(monkeypatch, depois=outro_pedido)
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())

        assert chamadas, (
            "o ficheiro novo não foi escrito com `os.replace`: "
            f"{resposta.status_code} {resposta.text}"
        )
        corpo = exigir_erro(resposta, 409, "cartaz_mudou")
        assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_MUDOU
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == "outro.webp"
        assert ac.cartazes_em_media() == [], (
            "perdida a corrida, o ficheiro novo tinha de ser apagado"
        )
        assert ac.temporarios_em_media() == []

    def test_o_evento_desapareceu_entretanto_e_404_e_o_novo_nao_fica(
        self, gestao: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        def outro_pedido() -> None:
            ac.executar_sql_a_parte(
                motor, "DELETE FROM eventos WHERE id = :id", id=ID_EVT_PUBLICADO
            )

        chamadas = ac.substituir_os_replace(monkeypatch, depois=outro_pedido)
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())

        assert chamadas, (
            "o ficheiro novo não foi escrito com `os.replace`: "
            f"{resposta.status_code} {resposta.text}"
        )
        exigir_erro(resposta, 404, "evento_inexistente")
        assert ac.cartazes_em_media() == []
        assert ac.temporarios_em_media() == []


class TestCorridaNoRetirar:
    """`UPDATE … SET imagem = NULL WHERE id = :id AND imagem IS :antigo` (ADR 0028, Retirar).

    Sem a condição, um retirar que perdesse a corrida com um `PUT` desfazia o
    cartaz novo e deixava-o órfão no disco. O retirar não tem `os.replace`
    onde enganchar: o "outro pedido" escreve imediatamente antes do `UPDATE`
    da app (`ac.antes_do_update_da_imagem`).
    """

    def test_a_imagem_mudou_entretanto_e_409_e_o_cartaz_do_outro_fica(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        _enviar_ok(gestao, ID_EVT_PUBLICADO)
        do_outro = ac.nome_de_cartaz_falso(0xB1)
        ficheiro_do_outro = ac.semear_ficheiro_em_media(do_outro)

        def outro_pedido() -> None:
            ac.executar_sql_a_parte(
                motor,
                "UPDATE eventos SET imagem = :nome WHERE id = :id",
                nome=do_outro,
                id=ID_EVT_PUBLICADO,
            )

        with ac.antes_do_update_da_imagem(outro_pedido) as apanhadas:
            resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert apanhadas, (
            "o gancho não viu nenhum `UPDATE eventos … imagem`: "
            f"{resposta.status_code} {resposta.text}"
        )
        corpo = exigir_erro(resposta, 409, "cartaz_mudou")
        assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_MUDOU
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == do_outro, (
            "o retirar desfez o cartaz que o outro pedido tinha posto"
        )
        assert ficheiro_do_outro.read_bytes() == ac.BYTES_FALSOS

    def test_o_evento_desapareceu_entretanto_e_404(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        _enviar_ok(gestao, ID_EVT_PUBLICADO)

        def outro_pedido() -> None:
            ac.executar_sql_a_parte(
                motor, "DELETE FROM eventos WHERE id = :id", id=ID_EVT_PUBLICADO
            )

        with ac.antes_do_update_da_imagem(outro_pedido) as apanhadas:
            resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert apanhadas, (
            "o gancho não viu nenhum `UPDATE eventos … imagem`: "
            f"{resposta.status_code} {resposta.text}"
        )
        exigir_erro(resposta, 404, "evento_inexistente")


class TestEliminarEDuplicar:
    def test_eliminar_o_evento_apaga_o_seu_cartaz(self, gestao: TestClient) -> None:
        nome = _enviar_ok(gestao, ID_EVT_PUBLICADO)["imagem"]
        resposta = gestao.delete(
            f"/gestao/eventos/{ID_EVT_PUBLICADO}", headers=CABECALHO_MUTACAO
        )
        assert resposta.status_code == 204, resposta.text
        assert not (ac.pasta_media() / nome).exists()
        assert ac.cartazes_em_media() == []

    def test_eliminar_o_evento_com_nome_importado_nao_o_apaga(
        self, gestao: TestClient
    ) -> None:
        ac.semear_ficheiro_em_media(NOME_IMPORTADO_DO_CENARIO)
        resposta = gestao.delete(
            f"/gestao/eventos/{ID_EVT_PUBLICADO}", headers=CABECALHO_MUTACAO
        )
        assert resposta.status_code == 204, resposta.text
        assert (ac.pasta_media() / NOME_IMPORTADO_DO_CENARIO).is_file()

    def test_duplicar_copia_o_nome_do_cartaz(self, gestao: TestClient) -> None:
        """Comportamento de hoje (F2-05b), preso: o rascunho partilha o ficheiro."""
        nome = _enviar_ok(gestao, ID_EVT_PUBLICADO)["imagem"]
        resposta = gestao.post(
            f"/gestao/eventos/{ID_EVT_PUBLICADO}/duplicar", headers=CABECALHO_MUTACAO
        )
        assert resposta.status_code == 201, resposta.text
        assert resposta.json()["imagem"] == nome
        assert ac.cartazes_em_media() == [nome]


class TestMensagensEConstantes:
    def test_imagem_invalida_tem_a_mensagem_do_cartaz(self, gestao: TestClient) -> None:
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, b"isto-nao-e-imagem")
        corpo = exigir_erro(resposta, 400, "imagem_invalida")
        assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_INVALIDO

    def test_as_constantes_do_servico_sao_as_do_adr(self) -> None:
        from app.services import cartazes

        assert cartazes.LADO_MAIOR_DO_CARTAZ == ac.LADO_MAIOR_DO_CARTAZ
        for nome in (
            "cartaz-" + "0" * 32 + ".webp",
            "cartaz-" + "0" * 32 + ".webp\n",
            "cartaz-" + "A" * 32 + ".webp",
            "cartaz-.webp",
            "x/cartaz-" + "0" * 32 + ".webp",
        ):
            assert bool(cartazes.PADRAO_NOME_DO_CARTAZ.fullmatch(nome)) == bool(
                ac.PADRAO_NOME_DO_CARTAZ.fullmatch(nome)
            )
        assert cartazes.MENSAGEM_CARTAZ_INVALIDO == ac.MENSAGEM_CARTAZ_INVALIDO
        assert cartazes.MENSAGEM_CARTAZ_DEMASIADO_GRANDE == (
            ac.MENSAGEM_CARTAZ_DEMASIADO_GRANDE
        )
        assert cartazes.MENSAGEM_CARTAZ_MUDOU == ac.MENSAGEM_CARTAZ_MUDOU
        assert cartazes.MENSAGEM_CARTAZ_NAO_GUARDADO == (
            ac.MENSAGEM_CARTAZ_NAO_GUARDADO
        )

    def test_os_limites_do_envio_sao_os_das_fotos(self) -> None:
        """Uma constante só, importada; nunca o número escrito duas vezes."""
        from app import envio
        from app.routers import fotos

        assert envio.LIMITE_DE_BYTES_DA_IMAGEM == ac.LIMITE_DE_BYTES_DA_IMAGEM
        assert envio.LIMITE_CONTENT_LENGTH_DA_IMAGEM == (
            ac.LIMITE_CONTENT_LENGTH_DA_IMAGEM
        )
        assert fotos.LIMITE_CONTENT_LENGTH == envio.LIMITE_CONTENT_LENGTH_DA_IMAGEM
