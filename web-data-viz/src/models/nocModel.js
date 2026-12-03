var database = require("../database/config");
var redis = require("../database/redis-noc");

// ===== feat/dash-vin =====

var PREFIXO_STATUS = "device:status:";
var PREFIXO_ULTIMO_IP = "device:lastip:"; // opcional: IP sem TTL, para o "Last received IP"

// Limites de alerta. Ajuste os números aqui: é o único lugar que decide o status.
// atencao: a partir deste valor | critico: a partir deste valor
var LIMITES = {
    latenciaMs: { atencao: 100, critico: 200 },
    jitterMs:   { atencao: 30,  critico: 60 },
    perdaPct:   { atencao: 2,   critico: 5 }
};

var NOMES_METRICAS = {
    latenciaMs: "Latência",
    jitterMs: "Jitter",
    perdaPct: "Packet loss"
};

var UNIDADES = { latenciaMs: " ms", jitterMs: " ms", perdaPct: "%" };


function nomeDaMaquina(id) {
    return "Rig-" + String(id).padStart(2, "0");
}

function lerJson(texto) {
    if (!texto) {
        return null;
    }
    try {
        return JSON.parse(texto);
    } catch (erro) {
        return null;
    }
}

// Olha cada métrica e devolve só as que passaram de algum limite:
// [{ nivel: "critico" | "atencao", texto: "Latência acima do limite crítico (210 ms)" }]
function avaliarMetricas(dadosRedis) {
    var achados = [];

    Object.keys(LIMITES).forEach(function (metrica) {
        var valor = dadosRedis[metrica];

        if (valor === null || valor === undefined) {
            return; // métrica não medida: não conta como alerta
        }

        var limite = LIMITES[metrica];
        var nome = NOMES_METRICAS[metrica];
        var mostrado = " (" + valor + UNIDADES[metrica] + ")";

        if (valor >= limite.critico) {
            achados.push({ nivel: "critico", texto: nome + " acima do limite crítico" + mostrado });
        } else if (valor >= limite.atencao) {
            achados.push({ nivel: "atencao", texto: nome + " acima do limite de atenção" + mostrado });
        }
    });

    return achados;
}

function classificarStatus(dadosRedis) {
    if (dadosRedis === null) {
        return "offline";
    }

    var achados = avaliarMetricas(dadosRedis);

    if (achados.some(function (a) { return a.nivel === "critico"; })) {
        return "critico";
    }
    if (achados.length > 0) {
        return "atencao";
    }
    return "normal";
}

function motivosDoStatus(status, dadosRedis) {
    if (status === "offline") {
        return ["Sem heartbeat válido"];
    }

    if (dadosRedis === null || status === "normal") {
        return []; // o modal mostra "Dentro dos limites" quando a lista vem vazia
    }

    return avaliarMetricas(dadosRedis).map(function (a) { return a.texto; });
}

function buscarFarm(idEmpresa, idFarm) {
    var instrucao = `
        SELECT id, nome FROM farm
        WHERE id = ${idFarm} AND id_empresa = ${idEmpresa};
    `;
    return database.executar(instrucao);
}

function buscarFarmsDaEmpresa(idEmpresa) {
    var instrucao = `
        SELECT id, nome FROM farm
        WHERE id_empresa = ${idEmpresa}
        ORDER BY nome;
    `;
    return database.executar(instrucao);
}

function buscarMaquinas(idEmpresa, idFarm) {
    var filtroFarm = idFarm ? ` AND f.id = ${idFarm}` : "";
    var instrucao = `
        SELECT m.id, m.mac_address, m.modelo, f.id AS id_farm
        FROM maquina m
        JOIN sessao s ON s.id = m.id_sessao
        JOIN farm f ON f.id = s.id_farm
        WHERE f.id_empresa = ${idEmpresa}${filtroFarm}
        ORDER BY m.id;
    `;
    return database.executar(instrucao);
}

function buscarUltimasColetas(idsMaquinas) {
    if (idsMaquinas.length === 0) {
        return Promise.resolve([]);
    }

    var instrucao = `
        SELECT id_maquina, MAX(data_hora_coleta) AS ultima
        FROM coleta_rede
        WHERE id_maquina IN (${idsMaquinas.join(",")})
        GROUP BY id_maquina;
    `;
    return database.executar(instrucao);
}

async function buscarNoRedis(linhas) {
    if (linhas.length === 0) {
        return { status: [], ultimoIp: [] };
    }

    var chavesStatus = linhas.map(function (l) { return PREFIXO_STATUS + l.mac_address; });
    var chavesIp = linhas.map(function (l) { return PREFIXO_ULTIMO_IP + l.mac_address; });

    var valores = await redis.mget(chavesStatus.concat(chavesIp));

    return {
        status: valores.slice(0, linhas.length).map(lerJson),
        ultimoIp: valores.slice(linhas.length)
    };
}

function trafegoAtual(dadosRedis) {
    if (dadosRedis === null) {
        return null;
    }

    var download = dadosRedis.downloadMbps;
    var upload = dadosRedis.uploadMbps;

    if ((download === undefined || download === null) && (upload === undefined || upload === null)) {
        return null;
    }

    return {
        downloadMbps: download === undefined ? null : download,
        uploadMbps: upload === undefined ? null : upload
    };
}

async function montarMaquinas(linhas) {
    var redisDados = await buscarNoRedis(linhas);

    var idsOffline = [];
    linhas.forEach(function (linha, i) {
        if (redisDados.status[i] === null) {
            idsOffline.push(linha.id);
        }
    });

    var coletas = await buscarUltimasColetas(idsOffline);
    var ultimaColetaPorId = {};
    coletas.forEach(function (c) {
        ultimaColetaPorId[c.id_maquina] = c.ultima ? new Date(c.ultima).toISOString() : null;
    });

    return linhas.map(function (linha, i) {
        var dados = redisDados.status[i];
        var online = dados !== null;
        var status = classificarStatus(dados);

        var ip = online ? dados.ip : redisDados.ultimoIp[i];

        return {
            id: linha.id,
            idFarm: linha.id_farm,
            nome: nomeDaMaquina(linha.id),
            mac: linha.mac_address,
            modelo: linha.modelo,
            ip: ip || null,
            ipUltimoRecebido: !online && Boolean(ip),
            latenciaMs: online ? dados.latenciaMs : null,
            jitterMs: online ? dados.jitterMs : null,
            perdaPct: online ? dados.perdaPct : null,
            status: status,
            ultimoContato: online ? dados.ultimoContato : (ultimaColetaPorId[linha.id] || null),
            motivos: motivosDoStatus(status, dados),
            trafego: trafegoAtual(dados) // o histórico do gráfico vem de /noc/trafego
        };
    });
}

async function painelDaFarm(idEmpresa, idFarm) {
    var farms = await buscarFarm(idEmpresa, idFarm);

    if (farms.length === 0) {
        return null;
    }

    var linhas = await buscarMaquinas(idEmpresa, idFarm);
    var maquinas = await montarMaquinas(linhas);

    return {
        farm: { id: farms[0].id, nome: farms[0].nome },
        maquinas: maquinas
    };
}


async function resumoDasFarms(idEmpresa) {
    var farms = await buscarFarmsDaEmpresa(idEmpresa);
    var linhas = await buscarMaquinas(idEmpresa, null);
    var maquinas = await montarMaquinas(linhas);

    return farms.map(function (farm) {
        var daFarm = maquinas.filter(function (m) { return m.idFarm === farm.id; });

        var online = daFarm.filter(function (m) { return m.status !== "offline"; }).length;
        var emAlerta = daFarm.filter(function (m) { return m.status !== "normal"; }).length;

        var status = "normal";
        if (daFarm.some(function (m) { return m.status === "offline" || m.status === "critico"; })) {
            status = "critica";
        } else if (daFarm.some(function (m) { return m.status === "atencao"; })) {
            status = "atencao";
        }

        return {
            id: farm.id,
            nome: farm.nome,
            maquinas: daFarm.length,
            online: online,
            emAlerta: emAlerta,
            status: status
        };
    });
}


var PONTOS_DO_GRAFICO = 60;

async function historicoDeTrafego(idEmpresa, idMaquina) {
    var instrucao = `
        SELECT c.data_hora_coleta, c.download_mbps, c.upload_mbps
        FROM coleta_rede c
        JOIN maquina m ON m.id = c.id_maquina
        JOIN sessao s ON s.id = m.id_sessao
        JOIN farm f ON f.id = s.id_farm
        WHERE m.id = ${idMaquina}
          AND f.id_empresa = ${idEmpresa}
          AND (c.download_mbps IS NOT NULL OR c.upload_mbps IS NOT NULL)
        ORDER BY c.data_hora_coleta DESC
        LIMIT ${PONTOS_DO_GRAFICO};
    `;

    var linhas = await database.executar(instrucao);

    // O MySQL devolve DECIMAL como texto, então converte para número
    function paraNumero(valor) {
        return valor === null || valor === undefined ? null : Number(valor);
    }

    return linhas.reverse().map(function (linha) {
        return {
            hora: new Date(linha.data_hora_coleta).toISOString(),
            downloadMbps: paraNumero(linha.download_mbps),
            uploadMbps: paraNumero(linha.upload_mbps)
        };
    });
}

// ===== main =====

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
    painelDaFarm,
    resumoDasFarms,
    historicoDeTrafego,
    getKPIs,
    getEficiencia,
    getMedicaoRede,
    getEficienciaAggregated,
    getMedicaoRedeAggregated
};
