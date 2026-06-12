import json
import anthropic
import pandas as pd

from app.schemas.canonical import CANONICAL_SCHEMAS
from app.services.transformer import ID_COLUMNS

MAX_OUTLIERS_POR_COLUMNA = 5
MAX_ANOMALIAS = 10
GAP_DIAS_GRANDE = 30
UMBRAL_RARA = 0.02  # 2%


SYSTEM_PROMPT_ANOMALIAS = """Eres un experto en datos de fabricación metálica. Recibes un \
resumen estadístico de un conjunto de datos ya normalizado y tu tarea es identificar qué \
valores podrían ser anómalos desde un punto de vista INDUSTRIAL — no solo estadístico.

Para cada outlier o patrón inusual, evalúa:
- ¿Es plausible en una fábrica real? (ej: un tiempo de ciclo de 8 min cuando la media es 4 min \
podría ser una pieza más compleja, no necesariamente un error)
- ¿Es físicamente imposible? (ej: tasa_scrap > 1, fecha futura, cantidad negativa) — estos son \
SIEMPRE anomalías
- ¿Sugiere un error de entrada de datos? (ej: un coste 10 veces mayor que el resto sugiere un \
error de unidades o un cero de más)

Devuelve ÚNICAMENTE JSON válido, sin texto adicional, sin markdown, sin backticks:
{
  "anomalias": [
    {
      "columna": "tiempo_ciclo",
      "fila_id": "OF-2849",
      "valor": 8.3,
      "severidad": "info|aviso|critico",
      "mensaje": "Tiempo de ciclo notablemente alto - verifica si es una pieza compleja o un error de registro"
    }
  ]
}

Reglas de severidad:
- critico: valor físicamente imposible (tasa_scrap > 1, cantidad negativa, fecha futura)
- aviso: estadísticamente inusual y podría ser un error de entrada de datos
- info: inusual pero plausible, FYI para el usuario

Si no hay anomalías relevantes devuelve: {"anomalias": []}
Máximo 10 anomalías — prioriza las más relevantes."""


def _id_columna(df: pd.DataFrame) -> str | None:
    return next((c for c in ID_COLUMNS if c in df.columns), None)


def _fila_id(df: pd.DataFrame, idx, id_col: str | None) -> str:
    if id_col is not None:
        val = df.at[idx, id_col]
        if pd.notna(val):
            return str(val)
    return str(idx)


def _stats_numerica(df: pd.DataFrame, col: str, id_col: str | None) -> dict | None:
    valores = df[col].dropna().astype(float)
    if len(valores) < 2:
        return None

    mediana = valores.median()
    q1, q3 = valores.quantile(0.25), valores.quantile(0.75)
    iqr = q3 - q1
    lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr

    # Outliers por rango IQR + valores negativos (en este dominio ninguna
    # cantidad, coste, tiempo o porcentaje es negativo — siempre es anómalo,
    # aunque la dispersión general de la columna no lo marque como outlier IQR)
    outliers_idx = set(valores[(valores < lower) | (valores > upper)].index)
    outliers_idx |= set(valores[valores < 0].index)
    outliers_idx = sorted(
        outliers_idx, key=lambda i: abs(valores.loc[i] - mediana), reverse=True
    )[:MAX_OUTLIERS_POR_COLUMNA]

    return {
        "columna": col,
        "media": round(float(valores.mean()), 4),
        "mediana": round(float(mediana), 4),
        "std": round(float(valores.std()), 4),
        "min": round(float(valores.min()), 4),
        "max": round(float(valores.max()), 4),
        "outliers": [
            {"id": _fila_id(df, i, id_col), "valor": round(float(valores.loc[i]), 4)}
            for i in outliers_idx
        ],
    }


def _stats_fecha(df: pd.DataFrame, col: str, id_col: str | None) -> dict | None:
    valores = df[col].dropna()
    if valores.empty:
        return None

    hoy = pd.Timestamp.now().normalize()
    entry = {
        "columna": col,
        "min": valores.min().strftime("%Y-%m-%d"),
        "max": valores.max().strftime("%Y-%m-%d"),
    }

    futuras_idx = valores[valores > hoy].index
    if len(futuras_idx) > 0:
        entry["fechas_futuras"] = [
            {"id": _fila_id(df, i, id_col), "fecha": valores.loc[i].strftime("%Y-%m-%d")}
            for i in futuras_idx[:MAX_OUTLIERS_POR_COLUMNA]
        ]

    ordenadas = sorted(valores.unique())
    huecos = []
    for a, b in zip(ordenadas, ordenadas[1:]):
        dias = (pd.Timestamp(b) - pd.Timestamp(a)).days
        if dias > GAP_DIAS_GRANDE:
            huecos.append({
                "desde": pd.Timestamp(a).strftime("%Y-%m-%d"),
                "hasta": pd.Timestamp(b).strftime("%Y-%m-%d"),
                "dias": int(dias),
            })
    if huecos:
        entry["huecos"] = huecos

    return entry


def _stats_categorica(df: pd.DataFrame, col: str) -> dict | None:
    valores = df[col].dropna()
    if valores.empty:
        return None

    total = len(valores)
    conteo = valores.value_counts()

    return {
        "columna": col,
        "distribucion": {str(k): int(v) for k, v in conteo.items()},
        "raras": [
            {"valor": str(k), "conteo": int(v), "frecuencia_pct": round(v / total * 100, 2)}
            for k, v in conteo.items()
            if v / total < UMBRAL_RARA
        ],
    }


def compute_stats(df: pd.DataFrame, schema: str) -> dict:
    """
    Calcula un resumen estadístico compacto del DataFrame ya normalizado (NO el
    DataFrame completo, solo agregados):
    - numericas: media, mediana, std, min, max y outliers (rango IQR), máx. 5 por columna
    - fechas: rango, fechas futuras respecto a hoy, huecos > 30 días entre fechas consecutivas
    - categoricas (enums del schema canónico): distribución de valores y categorías
      con frecuencia < 2% (posibles valores raros o errores de entrada)
    """
    if df.empty:
        return {"numericas": [], "fechas": [], "categoricas": []}

    id_col = _id_columna(df)
    numericas: list[dict] = []
    fechas: list[dict] = []
    categoricas: list[dict] = []

    for col in df.columns:
        serie = df[col]
        if pd.api.types.is_datetime64_any_dtype(serie):
            entry = _stats_fecha(df, col, id_col)
            if entry:
                fechas.append(entry)
        elif pd.api.types.is_numeric_dtype(serie):
            entry = _stats_numerica(df, col, id_col)
            if entry:
                numericas.append(entry)

    for col in CANONICAL_SCHEMAS.get(schema, {}).get("enums", {}):
        if col not in df.columns:
            continue
        entry = _stats_categorica(df, col)
        if entry:
            categoricas.append(entry)

    return {"numericas": numericas, "fechas": fechas, "categoricas": categoricas}


def _tiene_senales(stats: dict) -> bool:
    if any(e["outliers"] for e in stats.get("numericas", [])):
        return True
    if any(e.get("fechas_futuras") or e.get("huecos") for e in stats.get("fechas", [])):
        return True
    if any(e["raras"] for e in stats.get("categoricas", [])):
        return True
    return False


def detect_anomalies_with_claude(stats: dict, schema: str) -> list[dict]:
    """
    Envía el resumen estadístico a Claude para interpretación contextual y
    devuelve la lista de anomalías detectadas (cada una con "media" añadida
    si la columna es numérica, para mostrar "valor vs media" en el frontend).

    Devuelve [] si no hay señales de anomalía en las estadísticas o si la
    llamada a Claude falla — nunca rompe el pipeline.
    """
    if not _tiene_senales(stats):
        return []

    try:
        client = anthropic.Anthropic()
        user_message = (
            f"Schema: {schema}\n"
            f"Resumen estadístico:\n{json.dumps(stats, ensure_ascii=False)}"
        )
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1500,
            system=SYSTEM_PROMPT_ANOMALIAS,
            messages=[{"role": "user", "content": user_message}],
        )

        raw = response.content[0].text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]

        data = json.loads(raw)
        anomalias = [a for a in data.get("anomalias", []) if isinstance(a, dict)]

        medias = {e["columna"]: e["media"] for e in stats.get("numericas", [])}
        for a in anomalias:
            media = medias.get(a.get("columna"))
            if media is not None:
                a["media"] = media

        return anomalias[:MAX_ANOMALIAS]
    except Exception:
        return []
