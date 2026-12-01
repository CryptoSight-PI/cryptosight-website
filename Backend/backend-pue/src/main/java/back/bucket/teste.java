package back.bucket;

import software.amazon.awssdk.services.s3.S3Client;

public class teste {

    public static void main(String[] args) {

        try (S3Client s3 = S3Client.builder().build()) {

            System.out.println("Conexão com S3 funcionando!");

        } catch (Exception e) {

            System.out.println("Erro ao conectar com S3:");
            System.out.println(e.getMessage());

        }
    }
}


