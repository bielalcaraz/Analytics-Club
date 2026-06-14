from datetime import datetime

import pandas as pd


def enrich(df: pd.DataFrame, schema: str) -> pd.DataFrame:
    """
    Calcula columnas derivadas a partir de los datos ya mapeados, normalizados
    y validados contra el esquema canónico.

    Solo rellena valores que son nulos en origen o añade columnas nuevas —
    nunca sobreescribe un valor que ya viene del Excel.
    """
    result = df.copy()

    if schema == "mantenimiento":
        result = _enrich_mantenimiento(result)
    elif schema == "inventario":
        result = _enrich_inventario(result)
    elif schema == "ordenes_produccion":
        result = _enrich_ordenes_produccion(result)
    elif schema == "calidad":
        result = _enrich_calidad(result)

    return result


def _enrich_mantenimiento(df: pd.DataFrame) -> pd.DataFrame:
    if {"tiempo_parada_horas", "hora_inicio", "hora_fin"}.issubset(df.columns):
        def calc_tiempo_parada(row):
            if pd.notna(row["tiempo_parada_horas"]):
                return row["tiempo_parada_horas"]
            inicio_raw, fin_raw = row["hora_inicio"], row["hora_fin"]
            if pd.isna(inicio_raw) or pd.isna(fin_raw):
                return row["tiempo_parada_horas"]
            try:
                inicio = datetime.strptime(str(inicio_raw).strip(), "%H:%M")
                fin = datetime.strptime(str(fin_raw).strip(), "%H:%M")
            except ValueError:
                return row["tiempo_parada_horas"]
            # total_seconds() (no .seconds) para que un resultado negativo
            # indique turno nocturno cruzando medianoche -> sumar 24h
            horas = (fin - inicio).total_seconds() / 3600
            if horas < 0:
                horas += 24
            return round(horas, 2)

        df["tiempo_parada_horas"] = df.apply(calc_tiempo_parada, axis=1)

    if {"coste_reparacion", "tipo_mantenimiento"}.issubset(df.columns):
        def calc_coste_reparacion(row):
            if pd.notna(row["coste_reparacion"]):
                return row["coste_reparacion"]
            if row["tipo_mantenimiento"] == "preventivo":
                return 0.0
            return row["coste_reparacion"]

        df["coste_reparacion"] = df.apply(calc_coste_reparacion, axis=1)

    return df


def _enrich_inventario(df: pd.DataFrame) -> pd.DataFrame:
    if {"estado_stock", "stock_actual", "stock_minimo"}.issubset(df.columns):
        def calc_estado_stock(row):
            if pd.notna(row["estado_stock"]):
                return row["estado_stock"]
            actual, minimo = row["stock_actual"], row["stock_minimo"]
            if pd.isna(actual) or pd.isna(minimo):
                return row["estado_stock"]
            if actual < minimo:
                return "critico"
            if actual < minimo * 1.2:
                return "bajo"
            maximo = row.get("stock_maximo")
            if pd.notna(maximo) and actual > maximo * 0.9:
                return "exceso"
            return "ok"

        df["estado_stock"] = df.apply(calc_estado_stock, axis=1)

    if {"stock_unidad", "precio_coste_unidad", "stock_actual", "precio_coste"}.issubset(df.columns):
        def calc_valor_stock_total(row):
            unidad_stock = row["stock_unidad"]
            unidad_precio = row["precio_coste_unidad"]
            actual, precio = row["stock_actual"], row["precio_coste"]
            if pd.isna(unidad_stock) or pd.isna(unidad_precio) or pd.isna(actual) or pd.isna(precio):
                return None
            unidad_precio = str(unidad_precio).strip()
            if "/" not in unidad_precio:
                # "€" sin unidad por cantidad (ej: precio total, no por kg/uds...)
                # no se puede comparar con stock_unidad de forma fiable
                return None
            unidad_precio_base = unidad_precio.split("/")[-1].strip()
            if unidad_precio_base.lower() != str(unidad_stock).strip().lower():
                return None
            return round(float(actual) * float(precio), 2)

        df["valor_stock_total"] = df.apply(calc_valor_stock_total, axis=1)
    else:
        df["valor_stock_total"] = None

    if "ultima_salida" in df.columns:
        hoy = pd.Timestamp.now().normalize()

        def calc_dias_sin_movimiento(row):
            ultima_salida = row["ultima_salida"]
            if pd.isna(ultima_salida):
                return None
            return (hoy - pd.Timestamp(ultima_salida)).days

        df["dias_sin_movimiento"] = df.apply(calc_dias_sin_movimiento, axis=1)
    else:
        df["dias_sin_movimiento"] = None

    return df


def _enrich_ordenes_produccion(df: pd.DataFrame) -> pd.DataFrame:
    if {"cantidad_fabricada", "tasa_scrap"}.issubset(df.columns):
        def calc_unidades_rechazadas(row):
            cantidad, tasa = row["cantidad_fabricada"], row["tasa_scrap"]
            if pd.isna(cantidad) or pd.isna(tasa):
                return None
            return int(round(float(cantidad) * float(tasa)))

        df["unidades_rechazadas"] = df.apply(calc_unidades_rechazadas, axis=1)
    else:
        df["unidades_rechazadas"] = None

    if {"coste", "cantidad_fabricada"}.issubset(df.columns):
        def calc_coste_unitario(row):
            coste, cantidad = row["coste"], row["cantidad_fabricada"]
            if pd.isna(coste) or pd.isna(cantidad) or cantidad <= 0:
                return None
            return round(float(coste) / float(cantidad), 4)

        df["coste_unitario"] = df.apply(calc_coste_unitario, axis=1)
    else:
        df["coste_unitario"] = None

    return df


def _enrich_calidad(df: pd.DataFrame) -> pd.DataFrame:
    if {"cantidad_inspeccionada", "cantidad_rechazada"}.issubset(df.columns):
        def calc_tasa_rechazo_pct(row):
            inspeccionada, rechazada = row["cantidad_inspeccionada"], row["cantidad_rechazada"]
            if pd.isna(inspeccionada) or inspeccionada <= 0 or pd.isna(rechazada):
                return None
            return round(float(rechazada) / float(inspeccionada) * 100, 2)

        df["tasa_rechazo_pct"] = df.apply(calc_tasa_rechazo_pct, axis=1)
    else:
        df["tasa_rechazo_pct"] = None

    if {"resultado_inspeccion", "cantidad_rechazada"}.issubset(df.columns):
        def infer_resultado_inspeccion(row):
            if pd.notna(row["resultado_inspeccion"]):
                return row["resultado_inspeccion"]
            rechazada = row["cantidad_rechazada"]
            if pd.isna(rechazada):
                return row["resultado_inspeccion"]
            return "rechazado" if rechazada > 0 else "aprobado"

        df["resultado_inspeccion"] = df.apply(infer_resultado_inspeccion, axis=1)

    return df
