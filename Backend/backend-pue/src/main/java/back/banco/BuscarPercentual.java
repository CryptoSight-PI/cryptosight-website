package back.banco;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

public class BuscarPercentual {
    public double buscar(int idEmpresa) {

        String sql = """
            SELECT percentual_ti
            FROM empresa
            WHERE id = ?
        """;

        try {
            Connection conexao = ConexaoBanco.conectar();

            PreparedStatement comando = conexao.prepareStatement(sql);
            comando.setInt(1, idEmpresa);

            ResultSet resultado = comando.executeQuery();

            if (resultado.next()) {
                return resultado.getDouble("percentual_ti") / 100.0;
            }

        } catch (Exception erro) {
            erro.printStackTrace();
        }

        return 0;
    }

}
