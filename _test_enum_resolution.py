import sys
sys.path.insert(0, "backend")

import json
import tempfile
from pathlib import Path
import pandas as pd
import unittest.mock as mock
from app.services.transformer import resolve_enum_columns
from app.models.mapping import MappingResult, ColumnMapping

all_ok = True

def check(desc, ok):
    global all_ok
    if not ok:
        all_ok = False
    print(f"  [{'OK' if ok else 'FAIL'}] {desc}")


# Mapping minimo: una columna enum (tipo_defecto, esquema 'calidad')
mapping = MappingResult(
    schema_detectado="calidad",
    columnas=[
        ColumnMapping(origen="defecto", destino="tipo_defecto", tipo="string", confianza="alta"),
    ],
)

with tempfile.TemporaryDirectory() as tmpdir:
    enum_path = Path(tmpdir) / "enum_mappings.json"

    print("=== Nivel 2: valor nuevo -> llamada batched a Claude + persistencia ===")
    enum_path.write_text(
        json.dumps({"tipo_defecto": {"grieta": "grieta", "otro": "otro", "sin_defecto": "sin_defecto"}}),
        encoding="utf-8",
    )
    df = pd.DataFrame({"tipo_defecto": ["GRIETA", "ABOLLADURA", "ABOLLADURA"]})

    with mock.patch("app.services.transformer._ENUM_MAPPINGS_PATH", enum_path), \
         mock.patch("app.services.transformer._resolve_enum_values_with_claude",
                     return_value={"tipo_defecto": {"ABOLLADURA": "otro"}}) as mocked:
        resultado = resolve_enum_columns(df, mapping, "calidad")

        check("Claude llamado 1 vez (valores nuevos agrupados en una sola llamada)",
              mocked.call_count == 1)
        check("GRIETA resuelto vía nivel 1 -> 'grieta'", (df["tipo_defecto"] == "grieta").sum() == 1)
        check("ABOLLADURA resuelto vía nivel 2 -> 'otro'", (df["tipo_defecto"] == "otro").sum() == 2)
        check("Sin advertencias", resultado["advertencias"] == [])

    persisted = json.loads(enum_path.read_text(encoding="utf-8"))
    check("'abolladura' persistido en enum_mappings.json['tipo_defecto']",
          persisted.get("tipo_defecto", {}).get("abolladura") == "otro")

    print()
    print("=== Reprocesar el mismo Excel: nivel 1 ya resuelve, Claude NO se llama ===")
    df2 = pd.DataFrame({"tipo_defecto": ["ABOLLADURA", "grieta"]})
    with mock.patch("app.services.transformer._ENUM_MAPPINGS_PATH", enum_path), \
         mock.patch("app.services.transformer._resolve_enum_values_with_claude") as mocked2:
        resultado2 = resolve_enum_columns(df2, mapping, "calidad")
        check("Claude NO llamado en la segunda pasada (ya resuelto en nivel 1)",
              mocked2.call_count == 0)
        check("ABOLLADURA ya resuelto vía nivel 1 -> 'otro'", (df2["tipo_defecto"] == "otro").sum() == 1)

    print()
    print("=== Valor que Claude no puede resolver -> queda null + advertencia ===")
    enum_path.write_text(json.dumps({"tipo_defecto": {"grieta": "grieta", "otro": "otro"}}), encoding="utf-8")
    df3 = pd.DataFrame({"tipo_defecto": ["XYZ-DESCONOCIDO"]})
    with mock.patch("app.services.transformer._ENUM_MAPPINGS_PATH", enum_path), \
         mock.patch("app.services.transformer._resolve_enum_values_with_claude",
                     return_value={"tipo_defecto": {"XYZ-DESCONOCIDO": None}}):
        resultado3 = resolve_enum_columns(df3, mapping, "calidad")
        check("Valor sin match -> queda null", pd.isna(df3["tipo_defecto"].iloc[0]))
        check("Advertencia 'no se pudo normalizar' generada",
              any("no se pudo normalizar" in a for a in resultado3["advertencias"]))

    print()
    print("=== Columna con >50 valores únicos: se salta, no llama a Claude ===")
    enum_path.write_text(json.dumps({"tipo_defecto": {}}), encoding="utf-8")
    valores_60 = [f"valor_{i}" for i in range(60)]
    df4 = pd.DataFrame({"tipo_defecto": valores_60})
    with mock.patch("app.services.transformer._ENUM_MAPPINGS_PATH", enum_path), \
         mock.patch("app.services.transformer._resolve_enum_values_with_claude") as mocked4:
        resultado4 = resolve_enum_columns(df4, mapping, "calidad")
        check("Claude NO llamado (probable columna mal mapeada)", mocked4.call_count == 0)
        check("Advertencia 'valores únicos' generada",
              any("valores únicos" in a for a in resultado4["advertencias"]))
        check("Columna no modificada", df4["tipo_defecto"].tolist() == valores_60)

print()
print("Result:", "PASS" if all_ok else "FAIL")
