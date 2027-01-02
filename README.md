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
## Projeto relacionado

[Panorama Coop](https://github.com/FelipeDaNight/panorama-coop): painel web interativo das cooperativas de crédito, com dados reais do Banco Central.
