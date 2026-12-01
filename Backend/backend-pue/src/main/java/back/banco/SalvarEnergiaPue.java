package back.banco;

import java.sql.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

public class SalvarEnergiaPue {
    public void salvarEnergia(Integer idMaquina, String macAddress, Double somaEnergia) throws SQLException {

        String sql = " INSERT INTO energia_pue" +
                "(id_maquina, mac_adress, soma_energia, hora_registro)" +
                "VALUE (?,?,?,?)";
        try(Connection conexao = ConexaoBanco.conectar();
            PreparedStatement comando = conexao.prepareStatement(sql)){

            comando.setInt(1, idMaquina);
            comando.setString(2, macAddress);
            comando.setDouble(3, somaEnergia);
            comando.setTimestamp(4, Timestamp.valueOf(LocalDateTime.now()));

            comando.executeUpdate();

            System.out.println("Energia salva no banco!");

        }catch (SQLException e){
            e.printStackTrace();
        }

    }
}
