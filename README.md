# Curso-30JS-Mapa-do-Brasil

Dashboard GovTech com mapa SVG interativo do Brasil e dados oficiais do IBGE via [BrasilAPI](https://brasilapi.com.br/).

Projeto do **#30ProjetosJavaScript**.

## O que faz

- Renderiza o mapa do Brasil em SVG nativo (`path` por UF)
- Carrega as unidades federativas no início (`/api/ibge/uf/v1`)
- Ao clicar (ou pesquisar) um estado, busca em paralelo:
  - detalhes da UF (`/api/ibge/uf/v1/{sigla}`)
  - lista de municípios (`/api/ibge/municipios/v1/{sigla}`)
- Exibe painel com capital, região, código IBGE, contador e lista filtrável
- Hover com glow + dica; estado ativo destacado; esqueletos no carregamento

## Como rodar

Como a página carrega o SVG via `fetch`, abra com um servidor local (não use `file://`):

```bash
# Python
python -m http.server 5500

# ou Node (npx)
npx serve .
```

Depois acesse `http://localhost:5500`.

## Estrutura

```
├── index.html
├── css/estilos.css
├── js/aplicativo.js
└── assets/mapa-brasil.svg
```

## Créditos

- Dados: BrasilAPI / IBGE
- Malha SVG: [@svg-maps/brazil](https://www.npmjs.com/package/@svg-maps/brazil) (CC BY 4.0)
