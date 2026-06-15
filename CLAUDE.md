# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es esto

SaaS de dashboards de KPIs para empresas industriales pequeñas del sector metal (20-100 personas).
El problema: sus datos están en Excels caóticos y no pueden visualizar KPIs fácilmente.
La solución: suben el Excel → Claude mapea las columnas automáticamente → Python transforma,
valida y enriquece → tabla normalizada lista para un dashboard de KPIs.

## Cómo arrancar en local

```bash
# Terminal 1 — backend (desde backend/)
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # añadir ANTHROPIC_API_KEY
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend (desde frontend/)
npm install
npm run dev
```

- Frontend: http://localhost:3000
- API docs (Swagger): http://localhost:8000/docs

### Herramienta alternativa: Streamlit

`streamlit_app.py` (raíz del repo) es una UI de prueba que ejecuta el mismo pipeline backend
sin pasar por el frontend Next.js — útil para depurar transformaciones rápidamente.

```bash
streamlit run streamlit_app.py
```

Requiere `streamlit` instalado en el venv del backend (no está en `requirements.txt`) y
`backend/.env` con `ANTHROPIC_API_KEY`. Importa directamente los servicios de `backend/app/services/`.

## Tests

No hay test runner (pytest/jest) configurado — son dos scripts Python que se ejecutan
directamente desde la raíz del repo (`dataplant/`), con el venv del backend activo:

```bash
# Test unitario: _safe_map y _normalize_text_columns (transformer.py).
# Mockea Claude, no requiere red ni API key.
python _test_names2.py

# Test E2E completo: ejecuta el pipeline real (lectura → mapeo IA → transformación →
# enriquecimiento → validación de esquema → detección de anomalías IA) para las 4 hojas
# de dataplant_test_completo.xlsx (una por cada esquema canónico). Llama a la API de
# Claude de verdad → requiere ANTHROPIC_API_KEY en backend/.env.
python test_local.py
```

En Windows, los símbolos ✓/✗/⚠ y colores ANSI de `test_local.py` necesitan
`PYTHONIOENCODING=utf-8 python test_local.py` para no romper la consola.

Los outputs normalizados de `test_local.py` se guardan como CSV en `test_outputs/`.

El frontend (`frontend/`) no tiene script de test ni lint definido — solo `dev`, `build`, `start`.

## Arquitectura del pipeline

```
Frontend (Next.js :3000)  →  Backend (FastAPI :8000)  →  Anthropic API (claude-sonnet-4-6)
                                      ↓
                               Supabase (PostgreSQL + Storage) — pendiente de integrar
```

Claude NO genera código Python. Solo recibe muestras de datos (cabeceras + 10 filas) y
devuelve JSON; Python aplica las transformaciones de forma determinista.

### Flujo completo (`POST /api/upload` → revisión → `POST /api/confirm`)

1. **`/api/upload`**: valida extensión/tamaño, guarda el Excel en `/tmp/dataplant/{file_id}`,
   `read_excel_safe` (lee + `clean_structural_rows` elimina filas vacías/pies de página/totales),
   `extract_sample` (cabeceras + 10 filas) → **1ª llamada a Claude** (`claude_mapper.py`,
   `prompts.SYSTEM_PROMPT_METAL`) → `MappingResult` (lista de `ColumnMapping` + `schema_detectado`).
2. El frontend muestra `MappingReview.tsx`; el usuario revisa/edita el mapeo y confirma.
3. **`/api/confirm`** (`backend/app/api/upload.py`), en orden:
   - `detect_problematic_rows` (`transformer.py`): por cada fila/columna comprueba que el valor
     **original** sea coherente con el tipo/esquema esperado (fechas no parseables, IDs con un
     serial de fecha de Excel tipo `45756`, valores no numéricos en columnas float/integer).
     Las filas problemáticas se separan (`filas_excluidas`) y nunca llegan al resto del pipeline.
   - `apply_mapping_with_warnings` (`transformer.py`): aplica el JSON de mapeo — rename, cast de
     tipos, limpieza (`quitar_pct`/`quitar_euro`/`quitar_unidad`/`strip`), `extraer_unidad` (separa
     valor numérico + unidad vía `extract_value_and_unit`, p.ej. "3,45€/kg" → `3.45` + `"€/kg"`),
     normalización de valores categóricos vía `col.valores` (para columnas enum, un valor sin match
     en `col.valores` se conserva tal cual para que `resolve_enum_columns` lo resuelva después), y
     `_normalize_text_columns` (**2ª llamada a Claude** vía `normalize_free_text` para texto libre —
     las columnas de persona se saltan y usan `.str.title()` local). También detecta duplicados.
   - `resolve_enum_columns` (`transformer.py`): resolución en dos niveles para las columnas enum de
     `CANONICAL_SCHEMAS[schema]["enums"]`. Nivel 1: diccionario persistido
     `backend/app/data/enum_mappings.json`, comparado vía `_normalize_key` (minúsculas y sin
     acentos). Nivel 2: los valores que el nivel 1 no resuelve se mandan en UNA llamada batched a
     Claude (todas las columnas/valores nuevos juntos), que propone el canónico más adecuado; el
     resultado se persiste en `enum_mappings.json` para que el siguiente Excel (de cualquier
     cliente) ya lo resuelva en el nivel 1. Un valor que queda sin resolver (null) genera warning;
     una columna enum con más de 50 valores únicos se salta (probable mapeo erróneo) y avisa.
   - `validate_and_standardize` (`schema_validator.py`) contra `CANONICAL_SCHEMAS[schema_detectado]`:
     si falta una columna **requerida** lanza `SchemaValidationError` → `/confirm` aborta con
     `HTTPException(422)`. Si pasa, rellena columnas opcionales ausentes con `null`, valida enums
     (valores fuera de la lista generan warning, no bloquean) y reordena columnas.
   - `enrich` (`enricher.py`): calcula columnas derivadas por esquema (p.ej. `estado_stock` inferido
     desde `stock_actual`/`stock_minimo`, `valor_stock_total`, `tiempo_parada_horas` desde
     `hora_inicio`/`hora_fin`, `coste_unitario`, `unidades_rechazadas`, `tasa_rechazo_pct`,
     `dias_sin_movimiento`...). Solo rellena nulos o añade columnas nuevas, nunca sobreescribe un
     valor que venga del Excel. Las columnas tocadas se devuelven como `columnas_calculadas`.
   - Construye el warning de "valores no reconocidos" comparando los valores originales contra
     `col.valores`, para columnas categóricas no-enum (ej. `linea_produccion`) — las columnas enum
     ya las cubre `resolve_enum_columns`.
   - `detect_person_groups` (**3ª llamada a Claude**, `text_normalizer.py`): para columnas de
     persona (inspector, operario, técnico...) con ≥2 valores únicos, detecta posibles duplicados
     ("Pedro G." / "P.Garcia") para revisión manual opcional.
   - `compute_stats` + `detect_anomalies_with_claude` (**4ª llamada a Claude**, `anomaly_detector.py`):
     resumen estadístico (outliers IQR, fechas futuras/huecos, categorías raras <2%) → Claude evalúa
     si son anómalas industrialmente. Solo se llama si `compute_stats` ya detectó señales; nunca
     rompe el pipeline (`except Exception: []`).
   - Devuelve `filas`, `advertencias`, `normalizaciones`, `posibles_duplicados`, `grupos_personas`,
     `columnas_calculadas`, `anomalias`, `filas_excluidas`.
4. **`/api/review-persons`** (opcional): si `grupos_personas` no está vacío, el frontend
   (`PersonReview.tsx`) deja al usuario confirmar qué grupos unificar; este endpoint aplica solo
   los grupos confirmados (`replace` sobre la columna).

## Esquemas canónicos (`backend/app/schemas/canonical.py`)

`CANONICAL_SCHEMAS` define 4 esquemas (`ordenes_produccion`, `inventario`, `mantenimiento`,
`calidad`), cada uno con `required`, `optional` y `enums`. Los valores de los enums son siempre
**minúsculas y snake_case** (`estado_stock`: `ok|critico|bajo|exceso|bloqueado|en_cuarentena`,
`stock_unidad`: `kg|uds|m|l|m2|m3|t`, `turno`: `turno_a..c|turno_manana|turno_tarde|turno_noche`,
etc.). Este dict es la fuente de verdad para: validación de columnas requeridas/opcionales,
warnings de enum, `enrich()` y `compute_stats` (las columnas categóricas analizadas para
anomalías son las que tienen `enums` definidos aquí).

### Diccionario persistido de enums (`backend/app/data/enum_mappings.json`)

Base de conocimiento de equivalencias para las columnas enum de `CANONICAL_SCHEMAS` (p.ej.
"crítico"/"bien"/"hold" → `estado_stock`, "kgs"/"litros"/"uds." → `stock_unidad`,
"agrietamiento"/"fisura" → `tipo_defecto`...), indexada por columna destino y `_normalize_key`
(minúsculas, sin acentos). Crece con el tiempo: `resolve_enum_columns` (`transformer.py`) añade
nuevas entradas cada vez que Claude resuelve un valor que no aparecía en la muestra de 10 filas
ni en el diccionario.

## Estructura de archivos

```
dataplant/
├── README.md                  ← instrucciones de instalación (es.)
├── streamlit_app.py            ← UI de prueba del pipeline (sin frontend Next.js)
├── test_local.py                ← test E2E (llama a Claude real)
├── _test_names2.py               ← test unitario normalización de nombres
├── dataplant_test_completo.xlsx  ← fixture: 4 hojas, una por esquema canónico
├── test_outputs/                  ← CSVs generados por test_local.py
├── backend/
│   ├── .env                    ← ANTHROPIC_API_KEY (no commitear)
│   ├── requirements.txt
│   └── app/
│       ├── main.py              ← FastAPI app + CORS
│       ├── prompts.py           ← SYSTEM_PROMPT_METAL (mapeo de columnas, vocabulario sector metal)
│       ├── api/upload.py         ← /api/upload, /api/confirm, /api/review-persons, /api/health
│       ├── models/mapping.py     ← schemas Pydantic (ColumnMapping, MappingResult, requests/responses)
│       ├── schemas/canonical.py  ← CANONICAL_SCHEMAS (required/optional/enums por esquema)
│       ├── data/enum_mappings.json ← diccionario persistido de equivalencias enum (nivel 1)
│       └── services/
│           ├── excel_reader.py      ← lectura segura, limpieza filas estructurales, ficheros temp
│           ├── claude_mapper.py     ← 1ª llamada a Claude: mapeo de columnas
│           ├── transformer.py       ← aplica el mapeo (rename/cast/limpieza/extraer_unidad/valores)
│           ├── text_normalizer.py   ← 2ª y 3ª llamadas a Claude: texto libre + grupos de personas
│           ├── schema_validator.py  ← valida/estandariza contra CANONICAL_SCHEMAS
│           ├── enricher.py          ← columnas derivadas (KPIs base) por esquema
│           └── anomaly_detector.py  ← stats + 4ª llamada a Claude: detección de anomalías
└── frontend/
    └── src/
        ├── app/page.tsx               ← estado global del flujo (upload → mapping → personas → resultado)
        └── components/
            ├── UploadZone.tsx          ← drag & drop Excel
            ├── MappingReview.tsx        ← tabla editable, confianza por columna
            ├── PersonReview.tsx         ← revisión de grupos de nombres de persona
            └── NormalizedTable.tsx      ← resultado final normalizado
```

## Endpoints del backend

| Método | Ruta | Qué hace |
|--------|------|----------|
| POST | `/api/upload` | Recibe .xlsx/.xls, llama a Claude, devuelve mapeo propuesto |
| POST | `/api/confirm` | Recibe mapeo confirmado, transforma/valida/enriquece, devuelve datos |
| POST | `/api/review-persons` | Aplica unificaciones de nombres de persona confirmadas por el usuario |
| GET | `/api/health` | Health check |

## Decisiones de diseño importantes

1. **Claude solo recibe muestra, nunca el archivo completo** — privacidad + coste de tokens
2. **El archivo Excel se guarda en `/tmp/dataplant` durante la sesión** — se borra tras `/confirm`
3. **Multi-tenant desde el principio** — cada empresa tendrá schema PostgreSQL separado
4. **El prompt mejora con ejemplos acumulados** — tabla `mapeos_confirmados` en Supabase (pendiente)
5. **Sin LangChain** — Anthropic SDK directa, más simple y más barato
6. **Filas problemáticas se excluyen, nunca se adivinan** — si un valor no encaja con el tipo/
   esquema esperado, se aparta para revisión manual en vez de forzar una conversión
7. **`enrich()` nunca sobreescribe datos del Excel** — solo rellena huecos o añade columnas
   derivadas nuevas

## Contexto de negocio

- Clientes objetivo: fábricas metal 20-100 personas en España
- Precio: 79€ (Starter) / 149€ (Pro) / 299€ (Business) por mes
- Coste IA por cliente: ~0,50€/mes (insignificante)
- Infraestructura MVP: Railway + Supabase (~50€/mes total)
- Dos socios fundadores, recursos limitados, fase de validación

KPIs objetivo del dashboard (próxima fase, sobre los datos ya normalizados/enriquecidos):
OEE, tasa de rechazo, tiempo de ciclo medio por referencia/máquina, producción por turno,
merma por orden de fabricación, rendimiento por máquina.
