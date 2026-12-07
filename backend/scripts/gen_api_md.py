"""Régénère docs/API.md depuis docs/openapi.yaml. Usage : python scripts/gen_api_md.py (depuis backend/)."""
from pathlib import Path

import yaml

docs = Path(__file__).resolve().parents[2] / "docs"
spec = yaml.safe_load((docs / "openapi.yaml").read_text())
rows = []
for path, ops in spec["paths"].items():
    for method, op in ops.items():
        if method not in ("get", "post", "put", "patch", "delete"):
            continue
        sec = op.get("security")
        access = "Public" if sec == [] or (sec and {} in sec) else "JWT"
        desc = (op.get("description") or "").strip().split("\n")[0]
        rows.append(f"| {method.upper()} | `{path}` | {access} | {desc} |")
header = [
    "# Endpoints de l'API REST (v1)", "",
    "Généré depuis `docs/openapi.yaml` (source de vérité ; Swagger interactif sur `/api/docs/`).",
    "Régénérer : `python manage.py spectacular --file ../docs/openapi.yaml && python scripts/gen_api_md.py`.", "",
    "« JWT » = en-tête `Authorization: Bearer <access>`. Les contrôles de rôle et de propriété sont décrits dans "
    "`docs/SPECIFICATION.md` §3.", "",
    "| Méthode | Chemin | Accès | Description |", "|---|---|---|---|",
]
(docs / "API.md").write_text("\n".join(header + rows) + "\n")
print(len(rows), "opérations")
