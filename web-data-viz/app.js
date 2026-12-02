// environment selector
var ambiente_processo = 'desenvolvimento';
var caminho_env = ambiente_processo === 'producao' ? '.env' : '.env.dev';
require('dotenv').config({ path: caminho_env });

try {
  const fs = require('fs');
  const dotenv = require('dotenv');
  if (!process.env.CHAVE_GEMINI || process.env.CHAVE_GEMINI.trim() === '') {
    const prodPath = '.env';
    if (fs.existsSync(prodPath)) {
      const prodEnv = dotenv.parse(fs.readFileSync(prodPath));
      if (prodEnv.CHAVE_GEMINI && prodEnv.CHAVE_GEMINI.trim() !== '') {
        process.env.CHAVE_GEMINI = prodEnv.CHAVE_GEMINI;
      }
    }
  }
} catch (e) { }

var express = require('express');
var cors = require('cors');
var path = require('path');

var PORTA_APP = process.env.APP_PORT;
var HOST_APP = process.env.APP_HOST;

var app = express();

// const server = http.createServer(app)
// const wss = new WebSocketServer({ server, path: '/ws' })

var indexRouter = require("./src/routes/index");
var usuarioRouter = require("./src/routes/usuarios");
var empresasRouter = require("./src/routes/empresas");
var ufsRouter = require("./src/routes/ufs");
var dispositivosRouter = require("./src/routes/dispositivos");
var farmsRouter = require("./src/routes/farms");
var sessoesRouter = require("./src/routes/sessoes");
var financeiroRouter = require("./src/routes/financeiro");
var dashboardGeralRouter = require("./src/routes/dashboardGeralRoutes");
var nocRouter = require("./src/routes/noc");
var maquinasRouter = require("./src/routes/maquinas");
var nomeMaquinaRouter = require("./src/routes/nomeMaquina");
var javaApiRouter = require("./src/routes/javaApi");

// var bobIARouter = require("./src/routes/bobAIRoute");

// var poolApiRouter = require("./src/routes/pool-api");


app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(cors());

app.use("/", indexRouter);
app.use("/usuarios", usuarioRouter);
// app.use("/pool-api/v1/", poolApiRouter);
app.use("/empresas", empresasRouter);
app.use("/ufs", ufsRouter);
app.use("/dispositivos", dispositivosRouter);
app.use("/farms", farmsRouter);
app.use("/sessoes" , sessoesRouter);
app.use("/financeiro" , financeiroRouter);
app.use("/dashboard-geral", dashboardGeralRouter);
app.use("/noc", nocRouter);
app.use("/maquinas", maquinasRouter);
app.use("/nomeMaquina", nomeMaquinaRouter);
app.use("/api-java", javaApiRouter); 
// app.use("/bobIA", bobIARouter);


app.listen(PORTA_APP, function () {
  console.log(`Servidor rodando: http://${HOST_APP}:${PORTA_APP} (AMBIENTE=${process.env.AMBIENTE_PROCESSO})`);
});

// optional WebSocket server (disabled by default)
