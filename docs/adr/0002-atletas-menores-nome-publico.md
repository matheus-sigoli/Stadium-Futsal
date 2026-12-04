# ADR 0002: nome público dos atletas e fotos só com autorização

Status: aceito (03/12/2026), revisado no mesmo dia

## Contexto
Os atletas têm de 11 a 18 anos. A FPFS publica nomes completos e fotos de cadastro, mas republicá-los num site do clube amplia a exposição. O uso de imagem de criança exige autorização dos responsáveis (ECA; LGPD art. 14).

## Decisão
- Por padrão, o atleta aparece como **primeiro nome + último sobrenome** (ex.: "Marcello Camargo"), sem foto. A conversão acontece no sync (`nomePublico()`): o nome completo nunca é gravado em `data/stadium.json`.
- O clube pode ajustar o nome exibido e adicionar **foto** em `data/atletas.json`, por ID da FPFS (ex.: "Matheus Sigoli"). Prioridade: os principais artilheiros.
- Fotos entram pelo `scripts/fotos.mjs`, que copia para `assets/img/atletas/` e atualiza o `atletas.json`. **Só com autorização escrita** do responsável (menor) ou do próprio atleta (maior).
- Não usamos as fotos de cadastro da FPFS: são antigas, pequenas (175×235), têm marca d'água e pertencem à federação.

## Consequências
- Sem foto, o card mostra as iniciais do atleta.
- O sync não toca no `atletas.json`; os ajustes manuais sobrevivem às atualizações.
- Dois atletas com o mesmo nome público: a soma de gols e as fotos usam o ID, não o nome.
