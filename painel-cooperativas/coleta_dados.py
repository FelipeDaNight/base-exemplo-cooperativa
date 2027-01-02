"""Baixa os dados públicos do Banco Central e gera dados.js, usado pelo painel.

Uso:  python coleta_dados.py [pasta_de_cache]
Só usa a biblioteca padrão do Python.

Fontes:
- Balancetes mensais das cooperativas (documento 4010), bcb.gov.br
- Cadastro de sedes de cooperativas, olinda.bcb.gov.br
- complemento_cadastro.json: consulta por CNPJ na BrasilAPI. Traz o estado das
  cooperativas que já saíram do cadastro (incorporadas ou encerradas) e o nome
  fantasia das que estão sem filiação ou com nome pouco claro no cadastro do BC
"""
import csv, json, re, sys, urllib.request, zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import date
from pathlib import Path

AQUI = Path(__file__).parent
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else AQUI / "cache"
INICIO = (2025, 1)  # o plano de contas (Cosif) mudou em janeiro de 2025
URL = "https://www.bcb.gov.br/content/estabilidadefinanceira/cosif/cooperativas-de-credito/{}COOPERATIVAS.csv.zip"
SEDES = ("https://olinda.bcb.gov.br/olinda/servico/Instituicoes_em_funcionamento/versao/v1/odata/SedesCooperativas"
         "?%24format=json&%24select=CNPJ,NOME_INSTITUICAO,MUNICIPIO,UF,CLASSE,FILIACAO")
CONTAS = {
    "1000000009": "ativo", "2000000008": "ativo",  # realizável + permanente
    "1600000007": "credito", "4100000009": "depositos", "6000000004": "patrimonio",
    "1610000004": "emprestimos", "1620000001": "financiamentos",
    "1630000008": "rural", "1640000005": "imobiliario",
}
CAMPOS = ["ativo", "credito", "depositos", "patrimonio", "emprestimos", "financiamentos", "rural", "imobiliario"]
SISTEMAS = ["SICREDI", "SICOOB", "CRESOL", "UNICRED", "AILOS", "UNIPRIME", "CREDISIS"]
ROTULO = {"SICREDI": "Sicredi", "SICOOB": "Sicoob", "CRESOL": "Cresol", "UNICRED": "Unicred",
          "AILOS": "Ailos", "UNIPRIME": "Uniprime", "CREDISIS": "CrediSIS"}


def meses():
    a, m = INICIO
    while (a, m) <= (date.today().year, date.today().month):
        yield f"{a}{m:02d}"
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)


def baixa(mes):
    destino = CACHE / f"{mes}.zip"
    if not destino.exists():
        try:
            destino.write_bytes(urllib.request.urlopen(URL.format(mes), timeout=90).read())
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            return None  # mês ainda não publicado
    return destino


def le(caminho):
    with zipfile.ZipFile(caminho) as z:
        linhas = z.read(z.namelist()[0]).decode("latin-1").splitlines()
    topo = next(i for i, l in enumerate(linhas) if l.startswith("#DATA_BASE"))
    saida = {}
    for r in csv.DictReader(linhas[topo:], delimiter=";"):
        if r["DOCUMENTO"] != "4010":
            continue
        inst = saida.setdefault(r["CNPJ"], {"nome": r["NOME_INSTITUICAO"]})
        campo = CONTAS.get(r["CONTA"])
        if campo:
            inst[campo] = inst.get(campo, 0) + float(r["SALDO"].replace(",", "."))
    return saida


def titulo(s):
    s = re.sub(r"\s+", " ", s.replace(" LTDA.", "").replace(" LTDA", "")).strip(" .-")
    menores = {"DE", "DA", "DO", "DAS", "DOS", "E", "EM", "COM"}
    def p(w, i):
        if w in menores and i: return w.lower()
        if re.fullmatch(r"[A-Z]{2}(/[A-Z]{2})+", w) or w in {"SP","RJ","MG","PR","SC","RS","MT","MS","GO","BR","NE","DF","ES","BA","PB","RN"}: return w
        return "/".join("-".join(x.capitalize() for x in b.split("-")) for b in w.split("/"))
    return " ".join(p(w, i) for i, w in enumerate(s.split()))


def nome_curto(nome):
    """'COOPERATIVA DE CRÉDITO ... - SICOOB X' vira 'Sicoob X'."""
    n = re.sub(r"\s*-\s*EM LIQUIDA.*$", "", re.sub(r"\s+", " ", nome.upper()).strip())
    fim = n.split(" - ")[-1].strip()
    if " - " in n and len(re.sub(r"LTDA\.?", "", fim).strip()) >= 4 and not fim.startswith("COOPERATIVA"):
        return titulo(fim)
    m = re.search(r"\b(SICOOB|SICREDI|CRESOL|UNICRED|UNIPRIME|SISPRIME)\b.*", n)
    n = m.group(0) if m else re.sub(r"^COOPERATIVA DE (ECONOMIA E )?CR[ÉE]DITO\s*(M[ÚU]TUO|RURAL)?\s*(D[EOA]S?\s)?(LIVRE ADMISS[ÃA]O\s*(DE ASSOCIADOS\s*)?(D[EOA]S?\s)?)?", "", n) or n
    return titulo(n)


def sistema(*textos):
    t = " ".join(x or "" for x in textos).upper()
    return next((ROTULO[s] for s in SISTEMAS if s in t), "Outras")


def main():
    CACHE.mkdir(exist_ok=True)
    arq = CACHE / "sedes.json"
    if not arq.exists():
        arq.write_bytes(urllib.request.urlopen(SEDES, timeout=60).read())
    cadastro = {s["CNPJ"]: s for s in json.loads(arq.read_text("utf-8"))["value"]}
    extra = json.loads((AQUI / "complemento_cadastro.json").read_text("utf-8"))

    with ThreadPoolExecutor(4) as ex:
        arquivos = {m: p for m, p in zip(meses(), ex.map(baixa, meses())) if p}
    with ProcessPoolExecutor(4) as ex:
        dados = dict(zip(arquivos, ex.map(le, arquivos.values())))
    M = list(dados)

    coops, centrais, sem_uf = [], [], []
    for cnpj in sorted({c for d in dados.values() for c in d}):
        c, x = cadastro.get(cnpj), extra.get(cnpj, {})
        nome = (c or {}).get("NOME_INSTITUICAO") or x.get("razao_social") or next(d[cnpj]["nome"] for d in dados.values() if cnpj in d)
        classe = (c or {}).get("CLASSE")
        # Centrais e confederações guardam dinheiro das singulares: somá-las contaria duas vezes.
        if classe in ("Central", "Confederação") or re.search(r"COOPERATIVA CENTRAL|CONFEDERA|^CENTRAL |CENTRAL NACIONAL", nome.upper()):
            centrais.append(nome); continue
        uf = (c or {}).get("UF") or x.get("uf")
        if not uf: sem_uf.append(nome)
        fantasia = re.sub(r"\s+", " ", x.get("nome_fantasia") or "").strip()
        curto = titulo(fantasia) if len(fantasia) >= 4 and not fantasia.startswith("COOPERATIVA") else nome_curto(nome)
        curto = re.sub(r"\s*-?\s*Cooperativa de (Economia|Cr[ée]dito)\b.*$", "", curto) or curto
        serie = [[round(d[cnpj].get(k, 0) / 1e6, 2) if cnpj in d else None for d in dados.values()] for k in CAMPOS]
        coops.append({"id": cnpj, "n": curto, "r": re.sub(r"\s+", " ", nome).strip(), "uf": uf or "?",
                      "m": titulo((c or {}).get("MUNICIPIO") or x.get("municipio") or ""),
                      "s": sistema(nome, x.get("nome_fantasia"), (c or {}).get("FILIACAO")), "v": serie})
    saida = {"meses": M, "campos": CAMPOS, "gerado": date.today().isoformat(), "coops": coops}
    (AQUI / "dados.js").write_text("window.DADOS=" + json.dumps(saida, ensure_ascii=False, separators=(",", ":")) + ";\n", "utf-8")
    print(f"{M[0]} a {M[-1]}: {len(M)} meses, {len(coops)} singulares, {len(centrais)} centrais excluídas, sem UF: {sem_uf}")
    for c in centrais: print("  central:", c)


if __name__ == "__main__":
    main()
