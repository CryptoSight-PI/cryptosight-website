import sys
import os
import io

import pandas as pd

# Localiza a pasta tratamento-de-dados
sys.path.insert(
    0,
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

from configenvironment import s3, bucket_bronze, bucket_gold
from CURATED.utils import sanitizar_nome, buscar_maquinas_empresa
from raw_to_trusted import buscar_empresa, particao


def normalizar_mac(mac):
    return str(mac).strip().lower().replace("-", ":")


def main(idempresa, dia):

    nome_sanitizado = sanitizar_nome(buscar_empresa(idempresa))

    # O pipeline move os CSVs originais para "processados/" depois do silver,
    # então é lá que eles estão quando o gold roda
    prefixo_raw = f"processados/metrics/{particao(dia)}/"

    # Busca todas as máquinas cadastradas para a empresa
    maquinas = buscar_maquinas_empresa(idempresa)

    if not maquinas:
        print(f"Nenhuma máquina encontrada para empresa {idempresa}.")
        return

    paginator = s3.get_paginator("list_objects_v2")

    page_iterator = paginator.paginate(
        Bucket=bucket_bronze,
        Prefix=prefixo_raw
    )

    tabelas = []   # uma tabela (DataFrame) para cada CSV lido

    for page in page_iterator:

        for i in page.get("Contents", []):

            key = i["Key"]
            nome_arquivo = key.rsplit("/", 1)[-1]

            # Só CSVs desta empresa (nome começa com "id-" ou "id_")
            if not nome_arquivo.lower().endswith(".csv"):
                continue

            if "_processos_" in nome_arquivo.lower():
                continue

            if not (nome_arquivo.startswith(f"{idempresa}-")
                    or nome_arquivo.startswith(f"{idempresa}_")):
                continue

            conteudo = s3.get_object(
                Bucket=bucket_bronze,
                Key=key
            )["Body"].read()

            tabelas.append(
                pd.read_csv(io.BytesIO(conteudo), sep=";")
            )

    if not tabelas:
        print(f"Nenhum CSV original encontrado em {prefixo_raw} para a empresa {idempresa}.")
        return

    # Junta todos os CSVs do dia numa tabela só ("tudo junto")
    dados = pd.concat(tabelas, ignore_index=True)

    if "user" not in dados.columns:
        raise ValueError(f"Os CSVs não possuem a coluna user. Colunas: {list(dados.columns)}")

    # Coluna auxiliar só para comparar o MAC (os dados originais não são alterados)
    dados["_mac"] = dados["user"].apply(normalizar_mac)

    gravadas = 0
    ignorados = 0

    # Separa por MAC: cada grupo é uma máquina
    for mac, grupo in dados.groupby("_mac"):

        if mac not in maquinas:
            ignorados += len(grupo)
            continue

        ids = maquinas[mac]

        # Tira a coluna auxiliar e converte a tabela em JSON, sem tratar nada
        corpo = grupo.drop(columns=["_mac"]).to_json(
            orient="records",
            force_ascii=False,
            indent=4
        ).encode("utf-8")

        chave_destino = (
            f"{idempresa}/{nome_sanitizado}/"
            f"financeiro/{particao(dia)}/"
            f"{ids['id_farm']}/{ids['id_maquina']}/"
            f"financeiro.json"
        )

        s3.put_object(
            Bucket=bucket_gold,
            Key=chave_destino,
            Body=corpo,
            ContentType="application/json"
        )

        gravadas += 1
        print(f"[financeiro] gravou {chave_destino} ({len(grupo)} registros)")

    print(
        f"Financeiro concluído para empresa {idempresa} na data {particao(dia)}: "
        f"{len(dados)} registros lidos, {gravadas} máquinas gravadas, "
        f"{ignorados} registros sem máquina no banco."
    )