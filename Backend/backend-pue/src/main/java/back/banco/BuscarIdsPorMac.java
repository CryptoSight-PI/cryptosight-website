
package back.banco;

import back.model.IdsMaquinaFarm;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

public class BuscarIdsPorMac {

    public IdsMaquinaFarm buscarIdsPorMac(String enderecoMac) {

        String sql = "SELECT " +
                "e.id AS id_empresa, " +
                "f.id AS id_farm, " +
                "m.id AS id_maquina, " +
                "m.mac_address " +
                "FROM empresa e " +
                "JOIN farm f ON f.id_empresa = e.id " +
                "JOIN sessao s ON s.id_farm = f.id " +
                "JOIN maquina m ON m.id_sessao = s.id " +
                "WHERE m.mac_address = ?";

        try (Connection conexao = ConexaoBanco.conectar();
             PreparedStatement comando = conexao.prepareStatement(sql)) {

            comando.setString(1, enderecoMac);

            ResultSet resultado = comando.executeQuery();

            if (resultado.next()) {

                Integer idMaquina = resultado.getInt("id_maquina");
                Integer idFarm = resultado.getInt("id_farm");

                return new IdsMaquinaFarm(idMaquina, idFarm);
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return null;
    }
}
