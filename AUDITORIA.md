# Auditoria Sayford Gestão — 28/12/2026

Base: versão publicada 276e448b8bd8c9678b10da36e400c9af335f8cdf.
Sem migração de banco e sem acesso ou alterações em registros reais de alunos.

## Corrigido
- Agenda projetada de competência arbitrária: utiliza o mesmo motor da recorrência, respeita início, frequência, férias/bloqueios e exceções. A projeção é separada de aulas liberadas por pagamento; os ajustes da prévia são temporários e não alteram os registros reais. Permite copiar texto para WhatsApp e imprimir a lista em PDF.
- Planejador mensal central com contagem, horas previstas, status de liberação e coincidências de horário entre titulares diferentes.
- Financeiro: valores lançados versus previsão ainda não lançada, sem duplicar dependentes, sem cobrar pausas suspensas ou titulares com cobrança retida. Ação explícita de gerar pendências, não de confirmar pagamento, com verificação de duplicidade e vencimento limitado ao mês.
- Corrigida referência a variável inexistente na Agenda com dados, limites de 7/30 dias e horários da próxima aula.
- Datas civis locais em vez de interpretação UTC de YYYY-MM-DD: corrige primeiro dia do mês, aniversários, frequência e despesas. Evita datas inválidas de reposição e horário inexistente.
- Registro de aula: campo de hora, impede conclusão futura e registros duplicados no mesmo horário, permite completar registro rápido. Horas históricas usam duração registrada.
- Filtros financeiros para parciais e dispensadas e saldo parcial vencido; vencimento sugerido no lançamento manual.
- Texto inserido pelo usuário em campos auditados passa por escape HTML; links externos não têm acesso à janela de origem.
- Leitura paginada das coleções, evitando o limite de 1.000 registros da API, e proteção para não limpar pendência de uma revisão nova durante sincronização anterior. Comparação de backup inclui objetos aninhados, e a restauração exige preservar a versão anterior.
- Cache PWA atualizado para incluir o módulo de planejamento.

## Validação
Executar `node tests/logic.cjs` na raiz. São 29 verificações de lógica com dados fictícios, incluindo virada dezembro/janeiro, bloqueios, quinzenalidade (motor preservado), valores congelados, dependentes, validação de datas e cobrança parcial.

## Limites
- O modo conectado e as permissões do banco devem ser validados com uma conta de teste; não foi realizado teste destrutivo em produção.
- A arquitetura de sincronização ainda grava coleções completas e não oferece resolução transacional de concorrência entre dois aparelhos. Mudança estrutural de banco para sincronização por registro deve ser feita separadamente, com ensaio de migração e backup verificado.
- Projeções são previsões baseadas no cadastro vigente, não uma reconstituição histórica nem uma promessa de receita. Alterações na prévia não persistem após fechá-la.
