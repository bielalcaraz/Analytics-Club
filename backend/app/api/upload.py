import uuid
import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException
from app.models.mapping import UploadResponse, ConfirmRequest, ReviewPersonsRequest
from app.services.excel_reader import (
    validate_extension,
    read_excel_safe,
    extract_sample,
    save_temp_file,
    get_temp_file,
    cleanup_temp_file,
    MAX_SIZE_BYTES,
)
from app.services.claude_mapper import map_columns_with_claude
from app.services.transformer import (
    apply_mapping_with_warnings,
    dataframe_to_json,
    detect_problematic_rows,
    resolve_enum_columns,
    _PERSON_COLS,
)
from app.services.text_normalizer import detect_person_groups
from app.services.schema_validator import validate_and_standardize, SchemaValidationError
from app.schemas.canonical import CANONICAL_SCHEMAS
from app.services.enricher import enrich
from app.services.anomaly_detector import compute_stats, detect_anomalies_with_claude

router = APIRouter()


@router.post("/upload", response_model=UploadResponse)
async def upload_excel(file: UploadFile = File(...)):
    """
    Paso 1: Recibe el Excel, extrae muestra y llama a Claude para mapear columnas.
    """
    if not validate_extension(file.filename or ""):
        raise HTTPException(
            status_code=400,
            detail="Formato no válido. Solo se aceptan archivos .xlsx y .xls"
        )

    file_bytes = await file.read()
    if len(file_bytes) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="El archivo supera el límite de 20 MB"
        )

    file_id = str(uuid.uuid4())
    temp_path = save_temp_file(file_bytes, file_id, file.filename or "archivo.xlsx")

    try:
        df = read_excel_safe(temp_path)
        if df.empty:
            raise HTTPException(status_code=400, detail="El archivo está vacío o no tiene datos legibles")

        sample_data = extract_sample(df)
        mapping = map_columns_with_claude(
            headers=sample_data["headers"],
            sample_rows=sample_data["sample_rows"],
        )

        return UploadResponse(
            file_id=file_id,
            headers=sample_data["headers"],
            sample_rows=sample_data["sample_rows"],
            mapping=mapping,
            total_rows=sample_data["total_rows"],
        )

    except HTTPException:
        cleanup_temp_file(file_id)
        raise
    except Exception as e:
        cleanup_temp_file(file_id)
        raise HTTPException(status_code=500, detail=f"Error procesando el archivo: {str(e)}")


@router.post("/confirm")
async def confirm_mapping(body: ConfirmRequest):
    """
    Paso 2: Recibe el mapeo confirmado, transforma el Excel y detecta grupos de personas.
    Si grupos_personas no está vacío, el frontend mostrará el paso de revisión de personas.
    """
    temp_path = get_temp_file(body.file_id)
    if not temp_path:
        raise HTTPException(
            status_code=404,
            detail="Archivo no encontrado. Por favor vuelve a subir el Excel."
        )

    try:
        df = read_excel_safe(temp_path)

        # Detección de filas problemáticas: filas cuyo valor original no
        # encaja con el tipo/esquema esperado se separan para revisión
        # manual y nunca llegan al resto del pipeline.
        df_limpio, filas_excluidas = detect_problematic_rows(df, body.mapping)

        df_normalizado, advertencias, normalizaciones, posibles_duplicados = (
            apply_mapping_with_warnings(df_limpio, body.mapping)
        )

        # Resolución de enums en dos niveles: diccionario persistido
        # (enum_mappings.json) + Claude para valores nuevos no vistos antes.
        enum_resultado = resolve_enum_columns(
            df_normalizado, body.mapping, body.mapping.schema_detectado
        )
        advertencias.extend(enum_resultado["advertencias"])

        # Validación final de esquema canónico: garantiza columnas estándar
        # para que los dashboards funcionen igual independientemente de la empresa
        try:
            df_normalizado, schema_warnings = validate_and_standardize(
                df_normalizado, body.mapping.schema_detectado
            )
        except SchemaValidationError as e:
            raise HTTPException(status_code=422, detail=str(e))
        advertencias.extend(schema_warnings)

        # Enriquecimiento: calcula columnas derivadas (KPIs base) y rellena
        # huecos cuando se puede inferir el valor de forma fiable
        df_antes_enrich = df_normalizado.copy()
        df_normalizado = enrich(df_normalizado, body.mapping.schema_detectado)

        columnas_calculadas = []
        for col in df_normalizado.columns:
            if col not in df_antes_enrich.columns:
                if df_normalizado[col].notna().any():
                    columnas_calculadas.append(col)
            else:
                rellenado = df_antes_enrich[col].isna() & df_normalizado[col].notna()
                if rellenado.any():
                    columnas_calculadas.append(col)

        # Avisar de valores de origen no reconocidos en columnas categóricas
        # (ej: turno = "Juan" -> queda null en vez de inventar un turno).
        # Las columnas enum del esquema canónico ya las cubre resolve_enum_columns.
        enums_schema = CANONICAL_SCHEMAS.get(body.mapping.schema_detectado, {}).get("enums", {})
        partes_no_reconocidos = []
        total_no_reconocidos = 0
        for col in body.mapping.columnas:
            if not col.valores or col.tipo == "boolean":
                continue
            if col.destino in enums_schema:
                continue
            if col.origen not in df_limpio.columns:
                continue

            mapping_dict = dict(col.valores)

            def _reconocido(v, m=mapping_dict):
                return m.get(v.lower()) is not None or m.get(v) is not None

            raw_vals = df_limpio[col.origen].astype(str).str.strip()
            no_vacios = raw_vals[~raw_vals.isin(["", "nan", "None"])]
            sin_reconocer = ~no_vacios.apply(_reconocido)

            n = int(sin_reconocer.sum())
            if n > 0:
                muestra = list(dict.fromkeys(no_vacios[sin_reconocer].tolist()))[:3]
                muestra_str = ", ".join(f"'{v}'" for v in muestra)
                fila_word = "fila" if n == 1 else "filas"
                partes_no_reconocidos.append(
                    f"{col.destino} ({n} {fila_word} con valor no reconocido: {muestra_str})"
                )
                total_no_reconocidos += n

        if partes_no_reconocidos:
            advertencias.append(
                f"{total_no_reconocidos} fila(s) tienen valores no reconocidos en "
                f"columnas canónicas: " + ", ".join(partes_no_reconocidos)
            )

        # Detectar grupos de nombres de personas para revisión manual
        grupos_personas = []
        for col in body.mapping.columnas:
            if col.tipo != "string":
                continue
            dest = col.destino
            if dest not in df_normalizado.columns:
                continue
            if not any(kw in dest.lower() for kw in _PERSON_COLS):
                continue
            unique_vals = [
                str(v) for v in df_normalizado[dest].dropna().unique()
                if str(v) not in ("", "nan", "None")
            ]
            if len(unique_vals) < 2:
                continue
            grupos = detect_person_groups(dest, unique_vals)
            grupos_personas.extend(grupos)

        # Detección de anomalías: estadísticas con pandas + interpretación
        # contextual con Claude. Nunca debe romper el pipeline.
        try:
            stats = compute_stats(df_normalizado, body.mapping.schema_detectado)
            anomalias = detect_anomalies_with_claude(stats, body.mapping.schema_detectado)
        except Exception:
            anomalias = []

        rows = dataframe_to_json(df_normalizado)

        return {
            "columnas": df_normalizado.columns.tolist(),
            "filas": rows,
            "total_filas": len(rows),
            "schema": body.mapping.schema_detectado,
            "advertencias": advertencias,
            "normalizaciones": normalizaciones,
            "posibles_duplicados": posibles_duplicados,
            "grupos_personas": grupos_personas,
            "columnas_calculadas": columnas_calculadas,
            "anomalias": anomalias,
            "filas_excluidas": filas_excluidas,
            "total_filas_excluidas": len(filas_excluidas),
        }

    finally:
        cleanup_temp_file(body.file_id)


@router.post("/review-persons")
async def review_persons(body: ReviewPersonsRequest):
    """
    Paso 3 (opcional): Aplica las unificaciones de nombres confirmadas por el usuario.
    Solo modifica los grupos que el usuario ha aprobado explícitamente.
    """
    df = pd.DataFrame(body.filas)
    # Preservar orden de columnas
    cols = [c for c in body.columnas if c in df.columns]
    df = df[cols]

    for grupo in body.grupos_confirmados:
        if grupo.column_name not in df.columns:
            continue
        repl = {
            v: grupo.nombre_canonico
            for v in grupo.valores
            if v != grupo.nombre_canonico
        }
        if repl:
            df[grupo.column_name] = df[grupo.column_name].replace(repl)

    rows = dataframe_to_json(df)
    return {
        "columnas": df.columns.tolist(),
        "filas": rows,
        "total_filas": len(rows),
    }


@router.get("/health")
async def health():
    return {"status": "ok"}
