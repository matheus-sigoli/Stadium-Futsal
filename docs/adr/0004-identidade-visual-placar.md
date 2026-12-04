# ADR 0004: identidade visual baseada no placar de ginásio

Status: aceito (03/12/2026)

## Decisão
- **Cores**: só as do escudo: amarelo `#FFEB00` (pixel exato do `Logo.png`) e preto `#000`. Cada seção troca o campo de cor inteiro: amarelo, preto, amarelo…
- **Tipos**: Anton para títulos e números de placar; Fira Sans para texto, com números tabulares. Ambas sob licença SIL OFL e servidas do próprio site.
- **Ideia**: o placar da rodada de sábado. As quatro categorias seguidas na mesma quadra viram a seção "Última rodada", em números grandes amarelos sobre preto.
- **Peça interativa**: escolher categoria, temporada e campeonato recarrega tabela, jogos e artilharia juntos, com link compartilhável (`?cat=Sub-14&ano=2025&comp=868`).
- **Movimento**: Lottie só onde comunica algo: entrada do escudo, bola quicando enquanto carrega, troféu nos títulos e gol na confirmação da peneira. Tudo some com `prefers-reduced-motion`.
- **Sem**: gradientes, sombras, cartões com ícone, rótulos em caixa alta pequena e fotos de atletas (ver ADR 0002).
