# Dashboards de cooperativas de crédito

Dois projetos de análise de dados:

1. **[Panorama Coop](#panorama-coop)**: painel web interativo, com dados reais do Banco Central.
2. **[Dashboard em Power BI](#base-de-exemplo-cooperativa)**: estudo com uma base fictícia.

## Panorama Coop

**[Abrir o painel](https://felipedanight.github.io/base-exemplo-cooperativa/painel-cooperativas/)**

[![Painel Panorama Coop](painel-cooperativas/painel.png)](https://felipedanight.github.io/base-exemplo-cooperativa/painel-cooperativas/)

Mostra ativos, crédito, depósitos e patrimônio das cooperativas de crédito brasileiras, mês a mês desde janeiro de 2025. Dá para filtrar por estado, sistema e período, comparar com o Brasil, buscar uma cooperativa e baixar a lista em CSV.

- **Dados:** balancetes mensais e cadastro de sedes do Banco Central, completados por consulta de CNPJ na BrasilAPI.
- **Cuidados na análise:** só cooperativas singulares, para não contar duas vezes o dinheiro que elas deixam nas centrais. Os demais critérios estão em "Sobre os dados", no próprio painel.
- **Autoria:** construído com ajuda de IA (Claude Code), em HTML, CSS e JavaScript puros. Visual inspirado em um modelo de painel financeiro.
- **Para atualizar os dados:** `python painel-cooperativas/coleta_dados.py`

Projeto independente, sem vínculo com o Banco Central ou com as cooperativas citadas.

# Base de exemplo: cooperativa

Base de dados para praticar Power BI, com metas e resultados mensais de 2026 de uma cooperativa fictícia.

## Dashboard

![Dashboard de desempenho comercial no Power BI](dashboard.png)

*Imagem com o filtro de produto em "Seguro".* Para explorar o dashboard, baixe o arquivo [`dashboard-de-desempenho-comercial-cooperativa.pbix`](dashboard-de-desempenho-comercial-cooperativa.pbix) e abra no Power BI Desktop.

## Sobre a autoria

- **Dados:** são fictícios e foram gerados com ajuda de IA. Não representam nenhuma cooperativa, agência ou pessoa real.
- **Dashboard:** o dashboard em Power BI criado a partir desta base foi montado manualmente por mim.

## Conteúdo de `base-exemplo-cooperativa.xlsx`

| Aba | Linhas | Colunas |
|---|---|---|
| `Vendas` | 300 | Data, Agencia, Cidade, Produto, Gerente, Meta, Realizado, Clientes_Novos |
| `Agencias` | 5 | Agencia, Cidade, Gerente, Abertura |

As duas abas se relacionam pela coluna `Agencia`.