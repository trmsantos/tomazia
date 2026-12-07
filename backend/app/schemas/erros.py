"""O envelope de erro de toda a API, tal como o OpenAPI o promete."""

from __future__ import annotations

from pydantic import BaseModel


class RespostaDeErro(BaseModel):
    """`{"erro", "mensagem"}` da especificação, com dois opcionais.

    - `campo`: o campo do corpo a que o erro se refere (422 e alguns 409).
    - `segundos_em_falta`: os 429 com espera: `conta_bloqueada` do login e
      os dos limites das fotos e das novidades (com `Retry-After`).
    """

    erro: str
    mensagem: str
    campo: str | None = None
    segundos_em_falta: int | None = None
