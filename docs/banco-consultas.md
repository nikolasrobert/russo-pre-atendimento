# Consultas de demonstração no Supabase
Projeto: russo-pre-atendimento · Responsável: Elson Ramos
## 1. Fichas por temperatura
```sql
select temperatura, count(*) from fichas group by 1 order by 2 desc;
```
| temperatura | quantidade |
| --- | --- |
| morna | 6 |
| quente | 2 |
| fria | 1 |
O que mostra: quantas fichas chegaram quentes, mornas e frias. É a nota que o
sistema dá para o tatuador saber quem atender primeiro.
## 2. O que cada estúdio enxerga (regra de acesso)
```sql
select e.nome, count(f.id) from estudios e left join fichas f on f.estudio_id = e.id
group by 1;
```
| estúdio | fichas |
| --- | --- |
| Estúdio Exemplo | 9 |
| Outro Estúdio | 0 |
O que mostra: o "Outro Estúdio" existe no banco, mas não tem acesso a nenhuma das 9
fichas. Cada estúdio só vê os próprios dados.
## 3. Sessões marcadas com o nome do cliente
```sql
select c.nome, s.inicio, s.duracao_horas from sessoes s join fichas f on f.id =
s.ficha_id join clientes c on c.id = f.cliente_id where s.status = 'marcada';
```
| cliente | início | duração |
| --- | --- | --- |
| Ana Exemplo | 15/12/2026 | 4 h |
O que mostra: as tatuagens já agendadas. A sessão é criada sozinha quando o card vai
para "Agendado" no Trello com uma data.
