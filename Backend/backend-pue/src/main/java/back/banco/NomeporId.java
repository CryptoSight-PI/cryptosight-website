package back.banco;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

public class NomeporId {

    public String buscarNomeEmpresa(Integer empresaId) {

        Connection conexao = ConexaoBanco.conectar();

        String sql = "SELECT nome_fantasia FROM empresa WHERE id = ?";

        try {
            PreparedStatement stmt = conexao.prepareStatement(sql);

            stmt.setInt(1, empresaId);

            ResultSet resultado = stmt.executeQuery();

            if (resultado.next()) {
                return resultado.getString("nome_fantasia");
            }

            return null;

        } catch (SQLException erro) {
            System.out.println(erro.getMessage());
            return null;
        }
    }


}
