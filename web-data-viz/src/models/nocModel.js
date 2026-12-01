var database = require("../database/config");

function buildIntervalExpr(period) {
    switch (period) {
        case '24h':
            return 'NOW() - INTERVAL 24 HOUR';
        case '7d':
            return 'NOW() - INTERVAL 7 DAY';
        case '30d':
        default:
            return 'NOW() - INTERVAL 30 DAY';
    }
}

function getKPIs(id_farm, period) {
    var intervalExpr = buildIntervalExpr(period);
    var instrucaoSql = `
    select 
        sum(em.hashrate) as hashrate,
        sum(em.shares_aceitos) as shares_aceitos,
        sum(em.shares_rejeitados) as shares_rejeitados,
        sum(em.shares_stale) as shares_stale,
        count(distinct m.id) as maquinas_count,
        count(em.timestamp_medicao) as medicoes_count,

        round(
            (sum(em.shares_aceitos) * 100) / 
            nullif(sum(em.shares_aceitos )+ sum(em.shares_rejeitados ) + sum(em.shares_stale), 0), 2
        ) as pct_shares_aceitos,
        
        round(
            (sum(em.shares_rejeitados) * 100) / 
            nullif(sum(em.shares_aceitos )+ sum(em.shares_rejeitados ) + sum(em.shares_stale), 0), 2
        ) as pct_shares_rejeitados,
        
        round(
            (sum(em.shares_stale) * 100) / 
            nullif(sum(em.shares_aceitos )+ sum(em.shares_rejeitados ) + sum(em.shares_stale), 0), 2
        ) as pct_shares_stale
        /* last measured pool latency for this farm within the requested interval */
        , (
            select latencia_pool
            from medicao_rede mr
            where mr.id_farm = f.id
            and mr.timestamp_medicao >= ${intervalExpr}
            order by mr.timestamp_medicao desc
            limit 1
        ) as latencia_pool
    from eficiencia_maquina em
    join maquina as m
        on em.id_maquina = m.id
    join sessao as s
        on m.id_sessao = s.id
    join farm as f
        on f.id = s.id_farm
    where em.timestamp_medicao >= ${intervalExpr}
    and f.id = ?;
    `;

    console.log("Executando SQL KPIs: \n" + instrucaoSql, id_farm);
    return database.executar(instrucaoSql, [id_farm]);
}

function getEficiencia(id_farm, period) {
    var intervalExpr = buildIntervalExpr(period);
    var instrucaoSql = `
    select 
        em.hashrate as hashrate,
        em.shares_aceitos as shares_aceitos,
        em.shares_rejeitados as shares_rejeitados,
        em.shares_stale as shares_stale,
        -- return explicit ISO-like timestamp with Brasilia offset so frontend
        -- always receives an unambiguous string (e.g. 2026-11-30T17:56:18-03:00)
        -- date_format(em.timestamp_medicao, '%Y-%m-%dT%H:%i:%s-03:00') as timestamp_medicao
        em.timestamp_medicao as timestamp_medicao
        from eficiencia_maquina em
    join maquina as m
        on em.id_maquina = m.id
    join sessao as s
        on m.id_sessao = s.id
    join farm as f
        on f.id = s.id_farm
    where em.timestamp_medicao >= ${intervalExpr}
    and f.id = ?
    order by em.timestamp_medicao asc;
    `;

    console.log("Executando SQL Eficiencia: \n" + instrucaoSql, id_farm);
    return database.executar(instrucaoSql, [id_farm]);
}

function getEficienciaAggregated(id_farm, period, bucketSeconds) {
    var intervalExpr = buildIntervalExpr(period);
    var instrucaoSql = `
    select
        date_format(from_unixtime(floor(unix_timestamp(min(em.timestamp_medicao))/ ${bucketSeconds}) * ${bucketSeconds}), '%Y-%m-%dT%H:%i:%s-03:00') as timestamp_medicao,
        round(avg(em.hashrate),2) as hashrate,
        sum(em.shares_aceitos) as shares_aceitos,
        sum(em.shares_rejeitados) as shares_rejeitados,
        sum(em.shares_stale) as shares_stale
    from eficiencia_maquina em
    join maquina as m
        on em.id_maquina = m.id
    join sessao as s
        on m.id_sessao = s.id
    join farm as f
        on f.id = s.id_farm
    where em.timestamp_medicao >= ${intervalExpr}
    and f.id = ?
    group by floor(unix_timestamp(em.timestamp_medicao)/ ${bucketSeconds})
    order by timestamp_medicao asc;
    `;

    console.log("Executando SQL Eficiencia Aggregated: \n" + instrucaoSql, id_farm, bucketSeconds);
    return database.executar(instrucaoSql, [id_farm]);
}

function getMedicaoRede(id_farm, period) {
    var intervalExpr = buildIntervalExpr(period);
    var instrucaoSql = `
    select id, id_farm, latencia_pool, latencia_dns, latencia_gateway,
    -- return explicit ISO-like timestamp with Brasilia offset so frontend parses consistently
    date_format(timestamp_medicao, '%Y-%m-%dT%H:%i:%s-03:00') as timestamp_medicao
    from medicao_rede
    where id_farm = ?
    and timestamp_medicao >= ${intervalExpr}
    order by timestamp_medicao asc;
    `;

    console.log("Executando SQL Medicao Rede: \n" + instrucaoSql, id_farm);
    return database.executar(instrucaoSql, [id_farm]);
}

function getMedicaoRedeAggregated(id_farm, period, bucketSeconds) {
    var intervalExpr = buildIntervalExpr(period);
    var instrucaoSql = `
    select
        date_format(from_unixtime(floor(unix_timestamp(min(timestamp_medicao))/ ${bucketSeconds}) * ${bucketSeconds}), '%Y-%m-%dT%H:%i:%s-03:00') as timestamp_medicao,
        round(avg(latencia_pool),2) as latencia_pool
    from medicao_rede
    where id_farm = ?
    and timestamp_medicao >= ${intervalExpr}
    group by floor(unix_timestamp(timestamp_medicao)/ ${bucketSeconds})
    order by timestamp_medicao asc;
    `;

    console.log("Executando SQL Medicao Rede Aggregated: \n" + instrucaoSql, id_farm, bucketSeconds);
    return database.executar(instrucaoSql, [id_farm]);
}

module.exports = {
    getKPIs,
    getEficiencia,
    getMedicaoRede,
    getEficienciaAggregated,
    getMedicaoRedeAggregated
};
