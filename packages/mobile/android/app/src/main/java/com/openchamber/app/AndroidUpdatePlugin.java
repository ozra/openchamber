package com.openchamber.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/** Downloads only on a user action. Android owns the permission and installation dialogs. */
@CapacitorPlugin(name = "AndroidUpdate")
public class AndroidUpdatePlugin extends Plugin {
    private static final AtomicBoolean busy = new AtomicBoolean();
    private static final long LIMIT = 150L * 1024 * 1024;
    private static final String PRIVATE_VERSION = "[0-9]+\\.[0-9]+\\.[0-9]+-(?:oscar|orc[1-9][0-9]*(?:-dev)?)";

    @PluginMethod
    public void install(PluginCall call) {
        if (!busy.compareAndSet(false, true)) {
            call.reject("Update already in progress");
            return;
        }
        new Thread(() -> {
            try {
                Uri apk = verifiedDownload(call);
                getActivity().runOnUiThread(() -> {
                    try {
                        Intent view = new Intent(Intent.ACTION_VIEW)
                            .setDataAndType(apk, "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        getActivity().startActivity(view);
                        call.resolve();
                    } catch (RuntimeException error) {
                        call.reject("Installer unavailable");
                    } finally {
                        busy.set(false);
                    }
                });
            } catch (Exception error) {
                busy.set(false);
                call.reject("Update download or verification failed");
            }
        }, "apk-update").start();
    }

    // GET_SIGNATURES supports API 24+; this private channel has one fixed signer, no rotation.
    @SuppressWarnings("deprecation")
    private Uri verifiedDownload(PluginCall call) throws Exception {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        PackageInfo installed = pm.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNATURES);
        int code = call.getInt("versionCode", 0);
        String version = call.getString("version", "");
        String hash = call.getString("sha256", "");
        String token = call.getString("authorization", "");
        Uri url = Uri.parse(call.getString("url", ""));
        String path = "/opt/sysop/openchamber-android/OpenChamber-" + code + ".apk";
        if (!installed.versionName.matches(PRIVATE_VERSION) || code <= PackageInfoCompat.getLongVersionCode(installed)
            || !version.matches(PRIVATE_VERSION) || !hash.matches("[a-f0-9]{64}")
            || !token.startsWith("Bearer ") || !"https".equals(url.getScheme()) || url.getUserInfo() != null
            || !"/api/fs/raw".equals(url.getPath()) || !path.equals(url.getQueryParameter("path"))) {
            throw new IOException("Invalid update");
        }
        File directory = new File(context.getCacheDir(), "apk-updates");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("No update cache");
        File[] old = directory.listFiles();
        if (old != null) for (File entry : old) entry.delete();
        File file = File.createTempFile("update-", ".apk", directory);
        boolean verified = false;
        try {
            OkHttpClient client = new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
                .callTimeout(5, TimeUnit.MINUTES).readTimeout(45, TimeUnit.SECONDS).build();
            Request request = new Request.Builder().url(url.toString()).header("Authorization", token).build();
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (Response response = client.newCall(request).execute()) {
                if (response.code() != 200 || response.body() == null || response.body().contentLength() > LIMIT)
                    throw new IOException("Bad update response");
                try (InputStream input = response.body().byteStream(); FileOutputStream output = new FileOutputStream(file)) {
                    byte[] buffer = new byte[65536];
                    long total = 0;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        total += count;
                        if (total > LIMIT) throw new IOException("Oversized update");
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                    }
                }
            }
            if (!hash.equals(okio.ByteString.of(digest.digest()).hex())) throw new IOException("Wrong digest");
            PackageInfo candidate = pm.getPackageArchiveInfo(file.getPath(), PackageManager.GET_SIGNATURES);
            if (candidate == null || !installed.packageName.equals(candidate.packageName)
                || !version.equals(candidate.versionName) || code != PackageInfoCompat.getLongVersionCode(candidate)
                || installed.signatures == null || installed.signatures.length != 1
                || !Arrays.equals(installed.signatures, candidate.signatures)) throw new IOException("Wrong APK identity");
            Uri result = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
            verified = true;
            return result;
        } finally {
            if (!verified) file.delete();
        }
    }
}
