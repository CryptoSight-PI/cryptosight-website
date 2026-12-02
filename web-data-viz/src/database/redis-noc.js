var Redis = require("ioredis");

var redis = new Redis({
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT || 6379)
});

redis.on("error", function (erro) {
    console.error("Erro no Redis:", erro.message);
});

module.exports = redis;
