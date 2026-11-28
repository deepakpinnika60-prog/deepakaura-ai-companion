package com.jarvis.voiceassistant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Official Play-Store-compliant screen sharing: user approves the system
 * MediaProjection prompt, a visible foreground notification stays while sharing.
 */
public class ScreenCaptureService extends Service {
    public static volatile String latestJpeg = null;
    public static volatile boolean running = false;
    private static final String CH = "aura_screen";
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private long lastFrame = 0;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "stop".equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CH, "Screen sharing", NotificationManager.IMPORTANCE_LOW));
        Intent stop = new Intent(this, ScreenCaptureService.class).setAction("stop");
        PendingIntent pi = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        Notification n = b.setContentTitle("AURA is viewing your screen")
            .setSmallIcon(android.R.drawable.ic_menu_view).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Stop", pi).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            else startForeground(42, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }

        int code = intent != null ? intent.getIntExtra("code", 0) : 0;
        Intent data = intent != null ? intent.getParcelableExtra("data") : null;
        if (data == null) { stopSelf(); return START_NOT_STICKY; }
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            projection = mpm.getMediaProjection(code, data);
        } catch (Exception e) { projection = null; }
        if (projection == null) { stopSelf(); return START_NOT_STICKY; }

        thread = new HandlerThread("aura-cap"); thread.start();
        Handler h = new Handler(thread.getLooper());
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { stopSelf(); }
        }, h);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        float scale = Math.min(1f, 1080f / dm.widthPixels);
        int w = Math.round(dm.widthPixels * scale), ht = Math.round(dm.heightPixels * scale);
        reader = ImageReader.newInstance(w, ht, PixelFormat.RGBA_8888, 2);
        reader.setOnImageAvailableListener(r -> {
            Image img = null;
            try {
                img = r.acquireLatestImage();
                if (img == null) return;
                long now = System.currentTimeMillis();
                if (now - lastFrame < 700) return;
                lastFrame = now;
                Image.Plane p = img.getPlanes()[0];
                ByteBuffer buf = p.getBuffer();
                int rowPad = p.getRowStride() - p.getPixelStride() * w;
                Bitmap bmp = Bitmap.createBitmap(w + rowPad / p.getPixelStride(), ht, Bitmap.Config.ARGB_8888);
                bmp.copyPixelsFromBuffer(buf);
                Bitmap crop = Bitmap.createBitmap(bmp, 0, 0, w, ht);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                crop.compress(Bitmap.CompressFormat.JPEG, 70, out);
                latestJpeg = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                bmp.recycle(); crop.recycle();
            } catch (Exception ignored) {
            } finally { if (img != null) img.close(); }
        }, h);
        try {
            display = projection.createVirtualDisplay("aura-screen", w, ht, dm.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, h);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        running = true;
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false; latestJpeg = null;
        try { if (display != null) display.release(); } catch (Exception ignored) {}
        try { if (reader != null) reader.close(); } catch (Exception ignored) {}
        try { if (projection != null) projection.stop(); } catch (Exception ignored) {}
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }
}
