package com.priyanshu.spend;

import java.io.FileInputStream;
import java.nio.file.*;
import java.security.KeyStore;
import java.security.PublicKey;

public class UpdateTest {
    public static void main(String[] a) throws Exception {
        KeyStore ks = KeyStore.getInstance(KeyStore.getDefaultType());
        ks.load(new FileInputStream(a[0]), "android".toCharArray());
        PublicKey key = ks.getCertificate(ks.aliases().nextElement()).getPublicKey();
        byte[] zip = Files.readAllBytes(Paths.get("out/web.zip")), sig = Files.readAllBytes(Paths.get("out/web.zip.sig"));
        if (!Update.signed(zip, sig, key)) throw new AssertionError("good bundle rejected");
        if (Update.number(Update.unzip(zip).get("version.txt")) != Integer.parseInt(a[1])) throw new AssertionError("version");
        zip[zip.length / 2] ^= 1;
        if (Update.signed(zip, sig, key)) throw new AssertionError("tampered bundle accepted");
        System.out.println("update bundle ok");
    }
}
