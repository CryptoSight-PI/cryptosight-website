    package back.banco;

    import java.sql.*;
    import java.util.ArrayList;
    import java.util.List;

    import back.model.EnergiaMaquina;

    public class BuscarEnergiaPue {

        public List<EnergiaMaquina> buscarPorEmpresa(Integer idEmpresa) {

            List<EnergiaMaquina> maquinas = new ArrayList<>();

            String sql = "SELECT " +
                    "ep.id_maquina, " +
                    "ep.mac_adress, " +
                    "ep.soma_energia, " +
                    "ep.hora_registro " +
                    "FROM energia_pue ep " +
                    "JOIN maquina m ON m.id = ep.id_maquina " +
                    "JOIN sessao s ON s.id = m.id_sessao " +
                    "JOIN farm f ON f.id = s.id_farm " +
                    "WHERE f.id_empresa = ? " +
                    "AND ep.id_registro = (" +
                    "   SELECT MAX(ep2.id_registro) " +
                    "   FROM energia_pue ep2 " +
                    "   WHERE ep2.id_maquina = ep.id_maquina" +
                    ") " +
                    "ORDER BY ep.id_maquina";

            try (Connection conexao = ConexaoBanco.conectar();
                 PreparedStatement comando = conexao.prepareStatement(sql)) {

                comando.setInt(1, idEmpresa);

                ResultSet resultado = comando.executeQuery();

                while (resultado.next()) {

                    Integer idMaquina = resultado.getInt("id_maquina");
                    String mac = resultado.getString("mac_adress");
                    double energia = resultado.getDouble("soma_energia");

                    Timestamp horario = resultado.getTimestamp("hora_registro");

                    String horaRegistro = horario != null
                            ? horario.toString()
                            : "";

                    double pueIndividual = calcularPueIndividual(energia, idEmpresa);

                    EnergiaMaquina maquina = new EnergiaMaquina(
                            idMaquina,
                            mac,
                            energia,
                            horaRegistro,
                            pueIndividual
                    );

                    System.out.println("ID máquina: " + resultado.getInt("id_maquina"));
                    System.out.println("MAC: " + resultado.getString("mac_adress"));
                    System.out.println("Energia: " + resultado.getDouble("soma_energia"));
                    System.out.println("Horário: " + resultado.getTimestamp("hora_registro"));

                    maquinas.add(maquina);
                }

            } catch (SQLException e) {
                e.printStackTrace();
            }

            return maquinas;
        }


        public double calcularPueGeral(int idEmpresa) {

            List<EnergiaMaquina> maquinas = buscarPorEmpresa(idEmpresa);

            double energiaTI = 0;

            for (EnergiaMaquina maquina : maquinas) {
                energiaTI += maquina.getSomaEnergia();
            }

            double percentualTI = new BuscarPercentual().buscar(idEmpresa);

            if (energiaTI <= 0 || percentualTI <= 0) {
                return 0;
            }

            double energiaTotal = energiaTI / percentualTI;

            double pue = energiaTotal / energiaTI;

             return pue;
        }


        public double calcularPueIndividual(double energiaTI, int idEmpresa) {

            if (energiaTI <= 0) {
                return 0;
            }

            double percentualTI = new BuscarPercentual().buscar(idEmpresa);

            if (percentualTI <= 0) {
                return 0;
            }

            double energiaTotal = energiaTI / percentualTI;

            return energiaTotal / energiaTI;
        }


    }
