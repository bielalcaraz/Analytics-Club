"""
Dataplant — Test local del pipeline
Uso: python test_local.py
Requiere: pip install pandas openpyxl anthropic python-dotenv
"""

import os
import sys
import json
import platform
import pandas as pd
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / "backend" / ".env")

# ── CONFIGURACIÓN ───────────────────────────────────────────────────
if platform.system() == "Windows":
    EXCEL_PATH = r"C:\Users\alber\OneDrive\Documentos\VS Code\dataplant\dataplant_test_completo.xlsx"
else:
    EXCEL_PATH = "/mnt/c/Users/alber/OneDrive/Documentos/VS Code/dataplant/dataplant_test_completo.xlsx"

OUTPUT_DIR = Path("test_outputs")
OUTPUT_DIR.mkdir(exist_ok=True)

# Añadir el backend al path para importar los servicios
sys.path.insert(0, str(Path(__file__).parent / "backend"))

# ── COLORES PARA TERMINAL ───────────────────────────────────────────
OK    = "\033[92m✓\033[0m"
FAIL  = "\033[91m✗\033[0m"
WARN  = "\033[93m⚠\033[0m"
BOLD  = "\033[1m"
RESET = "\033[0m"

resultados = {"ok": 0, "fail": 0, "warn": 0}

def check(nombre, condicion, encontrado=None, esperado=None):
    if condicion:
        print(f"  {OK} {nombre}")
        resultados["ok"] += 1
    else:
        detalle = f" → encontrado: {encontrado!r}, esperado: {esperado!r}" if encontrado is not None else ""
        print(f"  {FAIL} {nombre}{detalle}")
        resultados["fail"] += 1

def warn(mensaje):
    print(f"  {WARN} {mensaje}")
    resultados["warn"] += 1

def separador(titulo):
    print(f"\n{BOLD}{'─'*55}{RESET}")
    print(f"{BOLD} {titulo}{RESET}")
    print(f"{BOLD}{'─'*55}{RESET}")

# ── IMPORTAR SERVICIOS DEL PIPELINE ────────────────────────────────
try:
    from app.services.excel_reader import read_excel_safe, extract_sample, clean_structural_rows
    from app.services.claude_mapper import map_columns_with_claude
    from app.services.transformer import (
        apply_mapping, dataframe_to_json, detect_problematic_rows,
        resolve_enum_columns, _load_enum_mappings, _normalize_key,
    )
    from app.services.enricher import enrich
    from app.services.schema_validator import validate_and_standardize
    from app.services.anomaly_detector import compute_stats, detect_anomalies_with_claude
    print(f"{OK} Servicios del pipeline importados correctamente")
except ImportError as e:
    print(f"{FAIL} Error importando servicios: {e}")
    print("  Asegúrate de ejecutar este script desde la raíz del proyecto dataplant")
    sys.exit(1)

# ── VERIFICAR ARCHIVO EXCEL ─────────────────────────────────────────
if not Path(EXCEL_PATH).exists():
    print(f"{FAIL} Archivo Excel no encontrado en: {EXCEL_PATH}")
    sys.exit(1)

print(f"{OK} Archivo Excel encontrado")

# ── FUNCIÓN PRINCIPAL DE PROCESAMIENTO ─────────────────────────────
def procesar_hoja(nombre_hoja, schema_esperado):
    separador(f"Hoja: {nombre_hoja}")

    # 1. Leer hoja
    try:
        df_raw = pd.read_excel(EXCEL_PATH, sheet_name=nombre_hoja, engine="openpyxl")
        df_raw = clean_structural_rows(df_raw)
        print(f"  {OK} Leída — {len(df_raw)} filas, {len(df_raw.columns)} columnas")
    except Exception as e:
        print(f"  {FAIL} Error leyendo hoja: {e}")
        return None

    # 2. Extraer muestra para Claude
    sample = extract_sample(df_raw)

    # 3. Llamar a Claude para mapeo
    print(f"  → Llamando a Claude para mapear columnas...")
    try:
        mapping = map_columns_with_claude(sample["headers"], sample["sample_rows"])
        print(f"  {OK} Schema detectado: {mapping.schema_detectado}")
        check("Schema correcto", mapping.schema_detectado == schema_esperado,
              mapping.schema_detectado, schema_esperado)
        print(f"  {OK} Columnas mapeadas: {len(mapping.columnas)}")
    except Exception as e:
        print(f"  {FAIL} Error en Claude mapper: {e}")
        return None

    # 4. Detectar filas problemáticas (antes de aplicar el mapeo)
    try:
        df_limpio, filas_excluidas = detect_problematic_rows(df_raw, mapping)
        if filas_excluidas:
            print(f"  {WARN} {len(filas_excluidas)} fila(s) excluida(s) por datos problemáticos:")
            for f in filas_excluidas:
                print(f"    - Fila Excel #{f['fila_excel']} ({f['columna']}): {f['motivo']}")
    except Exception as e:
        warn(f"Detección de filas problemáticas falló: {e}")
        df_limpio, filas_excluidas = df_raw, []

    # 5. Transformar
    try:
        df_norm, advertencias_dedup = apply_mapping(df_limpio, mapping)
        print(f"  {OK} Transformación aplicada — {len(df_norm)} filas")
        for adv in advertencias_dedup:
            warn(adv)
    except Exception as e:
        print(f"  {FAIL} Error en transformer: {e}")
        return None

    # 5b. Resolución de enums en dos niveles (diccionario persistido + Claude)
    try:
        enum_resultado = resolve_enum_columns(df_norm, mapping, mapping.schema_detectado)
        print(f"  {OK} Resolución de enums aplicada")
        for adv in enum_resultado["advertencias"]:
            warn(adv)
    except Exception as e:
        warn(f"Resolución de enums falló: {e}")

    # 6. Enriquecer
    try:
        df_norm = enrich(df_norm, mapping.schema_detectado)
        print(f"  {OK} Enriquecimiento aplicado")
    except Exception as e:
        warn(f"Enriquecimiento falló: {e}")

    # 7. Validar esquema canónico
    try:
        df_norm, advertencias = validate_and_standardize(df_norm, mapping.schema_detectado)
        if advertencias:
            for adv in advertencias:
                warn(adv)
        print(f"  {OK} Esquema canónico validado")
    except Exception as e:
        warn(f"Validación esquema falló: {e}")

    # 8. Guardar output
    output_path = OUTPUT_DIR / f"{nombre_hoja.lower().replace(' ', '_')}_output.csv"
    df_norm.to_csv(output_path, index=False)
    print(f"  {OK} Output guardado: {output_path}")

    # 9. Detección de anomalías
    anomalias = []
    try:
        stats = compute_stats(df_norm, mapping.schema_detectado)
        anomalias = detect_anomalies_with_claude(stats, mapping.schema_detectado)
        print(f"  {OK} Detección de anomalías ejecutada — {len(anomalias)} encontrada(s)")
        for a in anomalias:
            icono = {"critico": FAIL, "aviso": WARN, "info": OK}.get(a.get("severidad"), OK)
            print(f"    {icono} [{a.get('severidad')}] {a.get('columna')} · {a.get('fila_id')}: {a.get('mensaje')}")
    except Exception as e:
        warn(f"Detección de anomalías falló: {e}")

    return df_norm, anomalias, filas_excluidas


# ── VALIDACIONES COMUNES ────────────────────────────────────────────
def validar_comunes(df, schema):
    print(f"\n  {BOLD}Validaciones comunes:{RESET}")

    # Fechas sin timestamp
    for col in df.columns:
        if "fecha" in col.lower():
            valores = df[col].dropna().astype(str)
            con_timestamp = valores[valores.str.contains("T|:")]
            check(f"Fechas sin timestamp en {col}",
                  len(con_timestamp) == 0,
                  f"{len(con_timestamp)} filas con timestamp" if len(con_timestamp) > 0 else None)

    # Sin símbolo € en columnas numéricas
    for col in df.select_dtypes(include="object").columns:
        if col.endswith("_unidad"):
            continue  # las columnas de unidad SÍ llevan símbolo (€/kg, €/m)
        if any(x in col for x in ["coste", "precio", "importe"]):
            con_euro = df[col].dropna().astype(str).str.contains("€")
            check(f"Sin símbolo € en {col}", not con_euro.any())

    # Sin símbolo % en columnas numéricas
    for col in df.select_dtypes(include="object").columns:
        if any(x in col for x in ["scrap", "tasa", "porcentaje"]):
            con_pct = df[col].dropna().astype(str).str.contains("%")
            check(f"Sin símbolo % en {col}", not con_pct.any())


# ── VALIDACIONES POR SCHEMA ─────────────────────────────────────────
def validar_produccion(df, anomalias=None, filas_excluidas=None):
    print(f"\n  {BOLD}Validaciones producción:{RESET}")

    if "tasa_scrap" in df.columns:
        fuera_rango = df["tasa_scrap"].dropna()
        fuera_rango = fuera_rango[(fuera_rango < 0) | (fuera_rango > 1)]
        check("tasa_scrap entre 0 y 1", len(fuera_rango) == 0,
              f"{len(fuera_rango)} valores fuera de rango" if len(fuera_rango) > 0 else None)

    if "estado_orden_fabricacion" in df.columns:
        validos = {"completada","en_curso","bloqueada","pendiente","cancelada"}
        invalidos = df["estado_orden_fabricacion"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("estados válidos", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "turno" in df.columns:
        validos = {"turno_a","turno_b","turno_c","turno_manana","turno_tarde","turno_noche"}
        invalidos = df["turno"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("turnos válidos", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    # Duplicado eliminado
    if "numero_orden_fabricacion" in df.columns:
        of3015 = (df["numero_orden_fabricacion"] == "OF-3015").sum()
        check("OF-3015 aparece solo una vez (duplicado eliminado)",
              of3015 == 1, of3015, 1)

    # Fila con nulos conservada
    if "numero_orden_fabricacion" in df.columns:
        of3006 = df[df["numero_orden_fabricacion"] == "OF-3006"]
        check("OF-3006 existe en el output", len(of3006) > 0)
        if len(of3006) > 0:
            check("OF-3006 tiene cantidad_fabricada nula",
                  pd.isna(of3006["cantidad_fabricada"].values[0]))

    # Columnas calculadas
    check("columna unidades_rechazadas existe", "unidades_rechazadas" in df.columns)
    check("columna coste_unitario existe", "coste_unitario" in df.columns)

    # Detección de anomalías: OF-3016 tiene cantidad_fabricada = -50 (imposible)
    anomalias = anomalias or []
    of3016 = [
        a for a in anomalias
        if a.get("fila_id") == "OF-3016" and a.get("columna") == "cantidad_fabricada"
    ]
    check("OF-3016 (cantidad_fabricada negativa) detectada como anomalía",
          len(of3016) > 0)
    if of3016:
        check("OF-3016 anomalía con severidad 'critico'",
              of3016[0].get("severidad") == "critico",
              of3016[0].get("severidad"), "critico")

    # Fila con serial de Excel (45756) en numero_orden_fabricacion: se excluye
    # del dataset para revisión manual en vez de adivinar su valor correcto
    filas_excluidas = filas_excluidas or []
    check("Al menos 1 fila excluida por datos problemáticos",
          len(filas_excluidas) >= 1, len(filas_excluidas))

    if "numero_orden_fabricacion" in df.columns:
        con_serial = df["numero_orden_fabricacion"].astype(str).isin(["45756", "45756.0"])
        check("Fila con serial 45756 no aparece en numero_orden_fabricacion del dataset final",
              not con_serial.any())


def validar_mantenimiento(df, anomalias=None, filas_excluidas=None):
    print(f"\n  {BOLD}Validaciones mantenimiento:{RESET}")

    if "tipo_mantenimiento" in df.columns:
        validos = {"correctivo","preventivo","predictivo"}
        invalidos = df["tipo_mantenimiento"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("tipos mantenimiento válidos", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "resuelta" in df.columns:
        validos = {"si","no"}
        invalidos = df["resuelta"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("resuelta solo si/no", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "prioridad" in df.columns:
        validos = {"alta","media","baja"}
        invalidos = df["prioridad"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("prioridades válidas", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    # Tiempo calculado desde horas
    if "id_averia" in df.columns and "tiempo_parada_horas" in df.columns:
        av102 = df[df["id_averia"] == "AV-102"]
        if len(av102) > 0:
            val = av102["tiempo_parada_horas"].values[0]
            check("AV-102 tiempo_parada calculado (13:00→14:30 = 1.5h)",
                  abs(float(val) - 1.5) < 0.1 if pd.notna(val) else False,
                  val, 1.5)

        av108 = df[df["id_averia"] == "AV-108"]
        if len(av108) > 0:
            val = av108["tiempo_parada_horas"].values[0]
            check("AV-108 tiempo nocturno calculado (23:00→01:30 = 2.5h)",
                  abs(float(val) - 2.5) < 0.1 if pd.notna(val) else False,
                  val, 2.5)

        av103 = df[df["id_averia"] == "AV-103"]
        if len(av103) > 0:
            val = av103["coste_reparacion"].values[0]
            check("AV-103 coste_reparacion = 0 (preventivo sin coste)",
                  float(val) == 0.0 if pd.notna(val) else False,
                  val, 0.0)

        av107 = df[df["id_averia"] == "AV-107"]
        if len(av107) > 0:
            resuelta = av107["resuelta"].values[0]
            tiempo = av107["tiempo_parada_horas"].values[0]
            check("AV-107 resuelta = no", resuelta == "no", resuelta, "no")
            check("AV-107 tiempo_parada nulo", pd.isna(tiempo))

    if "id_averia" in df.columns and "prioridad" in df.columns:
        av111 = df[df["id_averia"] == "AV-111"]
        if len(av111) > 0:
            val = av111["prioridad"].values[0]
            check("AV-111 'URGENTE' (valor nuevo, resuelto vía dos niveles) → 'alta'",
                  val == "alta", val, "alta")


def validar_inventario(df, anomalias=None, filas_excluidas=None):
    print(f"\n  {BOLD}Validaciones inventario:{RESET}")

    if "estado_stock" in df.columns:
        validos = {"ok","critico","bajo","exceso","bloqueado","en_cuarentena"}
        invalidos = df["estado_stock"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("estados stock válidos", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "codigo_articulo" in df.columns and "estado_stock" in df.columns:
        mat011 = df[df["codigo_articulo"] == "MAT-011"]
        if len(mat011) > 0:
            val = mat011["estado_stock"].values[0]
            check("MAT-011 estado calculado automáticamente (stock<min → critico)",
                  val == "critico", val, "critico")

        mat009 = df[df["codigo_articulo"] == "MAT-009"]
        if len(mat009) > 0:
            val = mat009["estado_stock"].values[0]
            check("MAT-009 'exceso stock' → 'exceso'", val == "exceso", val, "exceso")

        mat013 = df[df["codigo_articulo"] == "MAT-013"]
        if len(mat013) > 0:
            val = mat013["estado_stock"].values[0]
            check("MAT-013 'AGOTADO' (valor nuevo, resuelto vía dos niveles) → 'critico'",
                  val == "critico", val, "critico")

    check("columna precio_coste_unidad existe", "precio_coste_unidad" in df.columns)
    check("columna valor_stock_total existe", "valor_stock_total" in df.columns)
    check("columna dias_sin_movimiento existe", "dias_sin_movimiento" in df.columns)

    if "precio_coste" in df.columns:
        con_texto = df["precio_coste"].dropna().astype(str)
        con_simbolo = con_texto[con_texto.str.contains("€|EUR|\\$", regex=True)]
        check("precio_coste sin símbolos de moneda", len(con_simbolo) == 0,
              f"{len(con_simbolo)} valores con símbolo" if len(con_simbolo) > 0 else None)


def validar_calidad(df, anomalias=None, filas_excluidas=None):
    print(f"\n  {BOLD}Validaciones calidad:{RESET}")

    if "resultado_inspeccion" in df.columns:
        validos = {"aprobado","rechazado","pendiente"}
        invalidos = df["resultado_inspeccion"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("resultado_inspeccion válido", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "tipo_defecto" in df.columns:
        validos = {"porosidad","rugosidad","dimension","grieta","sin_defecto","otro"}
        invalidos = df["tipo_defecto"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("tipo_defecto válido", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "turno" in df.columns:
        validos = {
            "turno_a", "turno_b", "turno_c",
            "turno_manana", "turno_tarde", "turno_noche"
        }
        invalidos = df["turno"].dropna()
        invalidos = invalidos[~invalidos.isin(validos)]
        check("turnos válidos", len(invalidos) == 0,
              invalidos.unique().tolist() if len(invalidos) > 0 else None)

    if "id_inspeccion" in df.columns and "resultado_inspeccion" in df.columns:
        ctrl506 = df[df["id_inspeccion"] == "CTRL-506"]
        if len(ctrl506) > 0:
            val = ctrl506["resultado_inspeccion"].values[0]
            check("CTRL-506 resultado inferido → aprobado (qty_ko=0)",
                  val == "aprobado", val, "aprobado")

        ctrl507 = df[df["id_inspeccion"] == "CTRL-507"]
        if len(ctrl507) > 0:
            val = ctrl507["resultado_inspeccion"].values[0]
            check("CTRL-507 resultado inferido → rechazado (qty_ko=22)",
                  val == "rechazado", val, "rechazado")

        ctrl511 = df[df["id_inspeccion"] == "CTRL-511"]
        if len(ctrl511) > 0 and "tipo_defecto" in df.columns:
            val = ctrl511["tipo_defecto"].values[0]
            check("CTRL-511 tipo_defecto 'GRIETA' → 'grieta'",
                  val == "grieta", val, "grieta")

        ctrl516 = df[df["id_inspeccion"] == "CTRL-516"]
        if len(ctrl516) > 0 and "tipo_defecto" in df.columns:
            val = ctrl516["tipo_defecto"].values[0]
            check("CTRL-516 tipo_defecto 'ABOLLADURA' (valor nuevo, resuelto vía dos niveles) → 'otro'",
                  val == "otro", val, "otro")

    check("columna tasa_rechazo_pct existe", "tasa_rechazo_pct" in df.columns)

    # Pie de página eliminado
    if "id_inspeccion" in df.columns:
        pie = df[df["id_inspeccion"].astype(str).str.contains("Elaborado", na=False)]
        check("Pie de página eliminado del output", len(pie) == 0,
              f"{len(pie)} filas con pie de página" if len(pie) > 0 else None)


# ── EJECUTAR TODOS LOS TESTS ────────────────────────────────────────
hojas = [
    ("Produccion_Marzo2025",   "ordenes_produccion", validar_produccion),
    ("Mantenimiento_Q1_2025",  "mantenimiento",      validar_mantenimiento),
    ("Almacen_Stock_2025",     "inventario",         validar_inventario),
    ("Control_Calidad_Q1",     "calidad",            validar_calidad),
]

for nombre_hoja, schema_esperado, validar_fn in hojas:
    resultado = procesar_hoja(nombre_hoja, schema_esperado)
    if resultado is not None:
        df, anomalias, filas_excluidas = resultado
        validar_comunes(df, schema_esperado)
        validar_fn(df, anomalias, filas_excluidas)

# ── PERSISTENCIA DEL DICCIONARIO DE ENUMS (NIVEL 1) ────────────────
separador("Diccionario persistido de enums (enum_mappings.json)")
enum_mappings = _load_enum_mappings()
for columna, valor_excel, canonico_esperado in [
    ("estado_stock", "AGOTADO", "critico"),
    ("prioridad", "URGENTE", "alta"),
    ("tipo_defecto", "ABOLLADURA", "otro"),
]:
    clave = _normalize_key(valor_excel)
    resuelto = enum_mappings.get(columna, {}).get(clave)
    check(f"enum_mappings.json['{columna}']['{clave}'] == '{canonico_esperado}' "
          f"(persistido por resolve_enum_columns, nivel 2 → nivel 1)",
          resuelto == canonico_esperado, resuelto, canonico_esperado)

# ── RESUMEN FINAL ───────────────────────────────────────────────────
separador("RESUMEN")
total = resultados["ok"] + resultados["fail"]
print(f"  {OK} Pasados:  {resultados['ok']}/{total}")
if resultados["fail"] > 0:
    print(f"  {FAIL} Fallidos: {resultados['fail']}/{total}")
if resultados["warn"] > 0:
    print(f"  {WARN} Avisos:   {resultados['warn']}")
print(f"\n  Outputs guardados en: {OUTPUT_DIR.resolve()}")
if resultados["fail"] == 0:
    print(f"\n  {BOLD}Pipeline verificado correctamente.{RESET}")
else:
    print(f"\n  {BOLD}Hay {resultados['fail']} test(s) fallidos — revisar antes de fijar referencia.{RESET}")
print()
