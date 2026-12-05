from typing import Optional, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.models.igreja import Igreja


def validar_igreja_dados_extras(db: Session, dados_extras: Optional[Dict[str, Any]]) -> None:
    """
    Valida a igreja informada em dados_extras.
    - Se o participante escolher 'Outra', exige o campo 'outra_igreja' preenchido
      e grava o nome digitado em dados_extras['igreja'] para exibição uniforme nos
      painéis, filtros, acomodações e relatórios.
    - Caso contrário, valida se o nome consta na lista oficial de igrejas cadastradas.
    """
    if not dados_extras or not isinstance(dados_extras, dict):
        return

    nome_igreja = dados_extras.get("igreja")
    if not nome_igreja or not str(nome_igreja).strip():
        return

    nome_limpo = str(nome_igreja).strip()
    outra_igreja_raw = dados_extras.get("outra_igreja")
    outra_igreja_limpa = str(outra_igreja_raw).strip() if outra_igreja_raw is not None else ""

    # Caso o participante tenha selecionado "Outra"
    if nome_limpo.lower() == "outra":
        if not outra_igreja_limpa:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Por favor, digite o nome da sua igreja no campo indicado."
            )
        dados_extras["igreja"] = outra_igreja_limpa
        dados_extras["outra_igreja"] = outra_igreja_limpa
        return

    # Caso seja uma retomada de triagem onde 'igreja' já foi substituída por 'outra_igreja'
    if outra_igreja_limpa and nome_limpo.lower() == outra_igreja_limpa.lower():
        dados_extras["igreja"] = outra_igreja_limpa
        dados_extras["outra_igreja"] = outra_igreja_limpa
        return

    igreja = db.query(Igreja).filter(Igreja.nome.ilike(nome_limpo)).first()
    if not igreja:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A igreja '{nome_limpo}' não foi encontrada na lista oficial. Por favor, escolha uma igreja válida ou selecione 'Outra'."
        )

    # Garante que não fique lixo de outra_igreja caso tenha trocado para igreja oficial
    dados_extras.pop("outra_igreja", None)
