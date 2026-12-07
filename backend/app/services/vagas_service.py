import json
import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Set, Tuple
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.evento import Evento
from app.models.inscricao import Inscricao
from app.models.diaria import InscricaoDiaria

logger = logging.getLogger(__name__)


def _extrair_dict_extras(dados_extras: Any) -> Dict[str, Any]:
    if not dados_extras:
        return {}
    if isinstance(dados_extras, dict):
        return dados_extras
    if isinstance(dados_extras, str):
        try:
            parsed = json.loads(dados_extras)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}
    return {}


def normalizar_genero(dados_extras: Any) -> str:
    """
    Retorna 'masculino', 'feminino' ou 'outro' com base em dados_extras.
    """
    ext = _extrair_dict_extras(dados_extras)
    raw = None
    for k, v in ext.items():
        kl = str(k).strip().lower()
        if kl in ("genero", "gênero", "sexo", "dyn_genero", "dyn_sexo") and v:
            raw = str(v).strip().lower()
            break
    if not raw:
        return "outro"
    if raw.startswith("m"):
        return "masculino"
    if raw.startswith("f"):
        return "feminino"
    return "outro"


def _normalizar_data_iso(valor: Any) -> Optional[str]:
    if not valor:
        return None
    s = str(valor).strip().split("T")[0]
    if not s:
        return None
    if "/" in s:
        partes = s.split("/")
        if len(partes) == 3 and len(partes[2]) == 4:
            return f"{partes[2]}-{partes[1].zfill(2)}-{partes[0].zfill(2)}"
    if len(s) == 10 and s[4] == "-" and s[7] == "-":
        return s
    return s


def obter_dias_evento(evento: Evento) -> List[str]:
    """
    Retorna a lista ordenada de datas ISO (YYYY-MM-DD) cobertas pelo evento
    (intervalo data_inicio..data_fim + eventuais dias extras em config_diarias).
    """
    dias_set: Set[str] = set()

    if evento.data_inicio and evento.data_fim:
        d_cur = evento.data_inicio.date() if hasattr(evento.data_inicio, "date") else evento.data_inicio
        d_end = evento.data_fim.date() if hasattr(evento.data_fim, "date") else evento.data_fim
        if isinstance(d_cur, str):
            try:
                d_cur = datetime.fromisoformat(d_cur.split("T")[0]).date()
            except Exception:
                d_cur = None
        if isinstance(d_end, str):
            try:
                d_end = datetime.fromisoformat(d_end.split("T")[0]).date()
            except Exception:
                d_end = None
        if d_cur and d_end and d_cur <= d_end:
            temp = d_cur
            while temp <= d_end:
                dias_set.add(temp.strftime("%Y-%m-%d"))
                temp += timedelta(days=1)

    config_diarias = evento.config_diarias or {}
    if isinstance(config_diarias, dict):
        dias_cfg = config_diarias.get("dias") or []
        if isinstance(dias_cfg, list):
            for item in dias_cfg:
                d_iso = _normalizar_data_iso(item.get("data") if isinstance(item, dict) else item)
                if d_iso:
                    dias_set.add(d_iso)

    return sorted(dias_set)


def _extrair_dias_participante(dados_extras: Any, dias_evento: List[str]) -> List[str]:
    ext = _extrair_dict_extras(dados_extras)
    dias_raw = None
    for k, v in ext.items():
        if str(k).strip().lower() in ("dias_estadia", "dyn_dias_estadia") and v:
            dias_raw = v
            break

    dias_norm: List[str] = []
    if isinstance(dias_raw, list):
        for d in dias_raw:
            iso = _normalizar_data_iso(d)
            if iso and iso not in dias_norm:
                dias_norm.append(iso)
    elif isinstance(dias_raw, str):
        for p in dias_raw.split(","):
            iso = _normalizar_data_iso(p)
            if iso and iso not in dias_norm:
                dias_norm.append(iso)

    return dias_norm if dias_norm else list(dias_evento)


def calcular_ocupacao_evento(evento: Evento, db: Session) -> Dict[str, Any]:
    """
    Calcula a ocupação real do evento unificando inscrições integrais ativas
    (status != CANCELADA) e diárias confirmadas (status == CONFIRMADA),
    tanto no geral quanto por dia e por gênero.
    """
    dias_evento = obter_dias_evento(evento)
    por_dia: Dict[str, Dict[str, int]] = {
        d: {"total": 0, "masculino": 0, "feminino": 0, "outro": 0}
        for d in dias_evento
    }

    inscricoes_ativas = db.query(Inscricao).filter(
        Inscricao.evento_id == evento.id,
        Inscricao.status != "CANCELADA"
    ).all()

    diarias_confirmadas = db.query(InscricaoDiaria).filter(
        InscricaoDiaria.evento_id == evento.id,
        InscricaoDiaria.status == "CONFIRMADA"
    ).all()

    # Contagem de participantes únicos por gênero (integral + diária)
    usuarios_todos: Set[Tuple[str, int]] = set()
    usuarios_masc: Set[Tuple[str, int]] = set()
    usuarios_fem: Set[Tuple[str, int]] = set()
    # Deduplicação por (usuario_id, dia) para evitar contagem dupla no mesmo dia
    ocupacao_usuario_dia: Set[Tuple[int, str]] = set()

    for ins in inscricoes_ativas:
        g = normalizar_genero(ins.dados_extras)
        uid_key = ("user", ins.usuario_id) if ins.usuario_id is not None else ("ins", ins.id)
        usuarios_todos.add(uid_key)
        if g == "masculino":
            usuarios_masc.add(uid_key)
        elif g == "feminino":
            usuarios_fem.add(uid_key)

        dias_ins = _extrair_dias_participante(ins.dados_extras, dias_evento)
        for d in dias_ins:
            if d not in por_dia:
                por_dia[d] = {"total": 0, "masculino": 0, "feminino": 0, "outro": 0}
            if ins.usuario_id is not None:
                if (ins.usuario_id, d) in ocupacao_usuario_dia:
                    continue
                ocupacao_usuario_dia.add((ins.usuario_id, d))
            por_dia[d]["total"] += 1
            por_dia[d][g] += 1

    for dia_ins in diarias_confirmadas:
        g = normalizar_genero(dia_ins.dados_extras)
        uid_key = ("user", dia_ins.usuario_id) if dia_ins.usuario_id is not None else ("dia", dia_ins.id)
        usuarios_todos.add(uid_key)
        if g == "masculino":
            usuarios_masc.add(uid_key)
        elif g == "feminino":
            usuarios_fem.add(uid_key)

        dias_selec = dia_ins.dias_selecionados
        lista_dias: List[str] = []
        if isinstance(dias_selec, list):
            for item in dias_selec:
                iso = _normalizar_data_iso(item)
                if iso and iso not in lista_dias:
                    lista_dias.append(iso)
        elif isinstance(dias_selec, str):
            for p in dias_selec.split(","):
                iso = _normalizar_data_iso(p)
                if iso and iso not in lista_dias:
                    lista_dias.append(iso)

        for d in lista_dias:
            if d not in por_dia:
                por_dia[d] = {"total": 0, "masculino": 0, "feminino": 0, "outro": 0}
            if dia_ins.usuario_id is not None:
                if (dia_ins.usuario_id, d) in ocupacao_usuario_dia:
                    continue
                ocupacao_usuario_dia.add((dia_ins.usuario_id, d))
            por_dia[d]["total"] += 1
            por_dia[d][g] += 1

    max_dia_total = max((v["total"] for v in por_dia.values()), default=0)
    max_dia_masc = max((v["masculino"] for v in por_dia.values()), default=0)
    max_dia_fem = max((v["feminino"] for v in por_dia.values()), default=0)

    total_geral = len(usuarios_todos)
    total_masc = len(usuarios_masc)
    total_fem = len(usuarios_fem)

    # Ocupação efetiva considera o maior valor entre o total geral e o pico diário,
    # garantindo que nunca exceda o limite em nenhum dia nem no geral.
    ocupado_geral = max(total_geral, max_dia_total)
    ocupado_masc = max(total_masc, max_dia_masc)
    ocupado_fem = max(total_fem, max_dia_fem)

    tipo_vagas = getattr(evento, "tipo_vagas", "GERAL") or "GERAL"
    if tipo_vagas == "GENERO":
        vagas_restantes_masc = (
            max(0, evento.vagas_masculinas - ocupado_masc)
            if evento.vagas_masculinas is not None
            else None
        )
        vagas_restantes_fem = (
            max(0, evento.vagas_femininas - ocupado_fem)
            if evento.vagas_femininas is not None
            else None
        )
        if evento.vagas_masculinas is not None or evento.vagas_femininas is not None:
            vagas_restantes = (vagas_restantes_masc or 0) + (vagas_restantes_fem or 0)
        else:
            vagas_restantes = None
    else:
        vagas_restantes = (
            max(0, evento.max_participantes - ocupado_geral)
            if evento.max_participantes is not None
            else None
        )
        vagas_restantes_masc = None
        vagas_restantes_fem = None

    return {
        "tipo_vagas": tipo_vagas,
        "total_inscritos": total_geral,
        "total_inscritos_masculino": total_masc,
        "total_inscritos_feminino": total_fem,
        "ocupado_geral": ocupado_geral,
        "ocupado_masculino": ocupado_masc,
        "ocupado_feminino": ocupado_fem,
        "max_dia_total": max_dia_total,
        "max_dia_masculino": max_dia_masc,
        "max_dia_feminino": max_dia_fem,
        "vagas_restantes": vagas_restantes,
        "vagas_restantes_masculinas": vagas_restantes_masc,
        "vagas_restantes_femininas": vagas_restantes_fem,
        "por_dia": por_dia,
    }


def validar_vagas_disponiveis(
    evento: Evento,
    dados_extras: Optional[Dict[str, Any]],
    db: Session,
    dias_solicitados: Optional[List[str]] = None
) -> None:
    """
    Valida rigorosamente se ainda há vagas disponíveis para o evento (integral ou diária).
    Quando tipo_vagas == 'GENERO':
      - Exige preenchimento do gênero.
      - Bloqueia novas inscrições daquele gênero se o limite do gênero já foi atingido
        no geral OU em qualquer dia do evento (inclusive para outros dias).
      - Também bloqueia caso qualquer dia solicitado já tenha atingido o limite do gênero.
    Quando tipo_vagas == 'GERAL':
      - Bloqueia se o limite max_participantes foi atingido no geral ou em qualquer dia.
    """
    ocupacao = calcular_ocupacao_evento(evento, db)
    tipo_vagas = ocupacao["tipo_vagas"]
    por_dia = ocupacao["por_dia"]

    if tipo_vagas == "GENERO":
        genero = normalizar_genero(dados_extras)
        if genero not in ("masculino", "feminino"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O preenchimento do campo Gênero é obrigatório para inscrição neste evento."
            )

        if genero == "feminino":
            limite = evento.vagas_femininas
            if limite is not None:
                if ocupacao["ocupado_feminino"] >= limite:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Infelizmente as vagas femininas para este evento foram esgotadas."
                    )
                if dias_solicitados:
                    for d in dias_solicitados:
                        d_iso = _normalizar_data_iso(d)
                        if d_iso and por_dia.get(d_iso, {}).get("feminino", 0) >= limite:
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Infelizmente as vagas femininas para este evento foram esgotadas."
                            )
        else:
            limite = evento.vagas_masculinas
            if limite is not None:
                if ocupacao["ocupado_masculino"] >= limite:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Infelizmente as vagas masculinas para este evento foram esgotadas."
                    )
                if dias_solicitados:
                    for d in dias_solicitados:
                        d_iso = _normalizar_data_iso(d)
                        if d_iso and por_dia.get(d_iso, {}).get("masculino", 0) >= limite:
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Infelizmente as vagas masculinas para este evento foram esgotadas."
                            )
    else:
        if evento.max_participantes is not None:
            if ocupacao["ocupado_geral"] >= evento.max_participantes:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Infelizmente as vagas para este evento foram esgotadas."
                )
            if dias_solicitados:
                for d in dias_solicitados:
                    d_iso = _normalizar_data_iso(d)
                    if d_iso and por_dia.get(d_iso, {}).get("total", 0) >= evento.max_participantes:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Infelizmente as vagas para este evento foram esgotadas."
                        )
