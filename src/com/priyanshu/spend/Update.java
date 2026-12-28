package com.priyanshu.spend;

import java.io.*;
import java.security.GeneralSecurityException;
import java.security.PublicKey;
import java.security.Signature;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** The screens bundle a release carries: accepted only if signed with the same key as the app. */
final class Update {
    static final List<String> FILES = Arrays.asList("index.html", "app.css", "app.js", "logic.js", "rules.txt", "version.txt", "native.txt");

    static boolean signed(byte[] data, byte[] sig, PublicKey key) {
        try {
            Signature s = Signature.getInstance("SHA256withRSA");
            s.initVerify(key);
            s.update(data);
            return s.verify(sig);
        } catch (GeneralSecurityException e) { return false; }
    }

    static byte[] read(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0; ) {
            out.write(b, 0, n);
            if (out.size() > limit) throw new IOException("Too large");
        }
        return out.toByteArray();
    }

    /** Only the expected names, all of them, and nothing with a path. */
    static Map<String, byte[]> unzip(byte[] zip) throws IOException {
        Map<String, byte[]> files = new HashMap<String, byte[]>();
        ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip));
        for (ZipEntry e; (e = z.getNextEntry()) != null; )
            if (FILES.contains(e.getName())) files.put(e.getName(), read(z, 1 << 20));
        if (files.size() != FILES.size()) throw new IOException("Incomplete bundle");
        return files;
    }

    static int number(byte[] b) throws IOException { return Integer.parseInt(new String(b, "UTF-8").trim()); }
}
