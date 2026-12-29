package com.rarerme.app;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Parcel;
import android.util.Log;

/**
 * Opens the live site full screen in the phone's own browser (a Trusted Web Activity).
 * The few calls it needs from androidx.browser are written out here, so it builds without any library.
 */
public class Main extends Activity {
    private static final String TABS = "android.support.customtabs.";
    private static final String SERVICE = TABS + "ICustomTabsService";
    private static final int NEW_SESSION = IBinder.FIRST_CALL_TRANSACTION + 2;

    /** Identifies this app to the browser. The browser's news about the page is not needed. */
    private final Binder session = new Binder() {
        @Override
        protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) {
            if (code == INTERFACE_TRANSACTION) {
                reply.writeString(TABS + "ICustomTabsCallback");
            } else if (reply != null) {
                reply.writeNoException();
                reply.writeInt(0);
            }
            return true;
        }
    };

    private final Handler handler = new Handler();
    private ServiceConnection connection;
    private boolean opened;
    private boolean inFront;
    /** Opens the site once this screen is in front: Android refuses to open a browser from behind. */
    private Runnable waiting;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) { // The browser was already open on top and Android rebuilt this screen.
            finish();
            return;
        }
        final String browser = browser();
        if (browser == null) {
            open(null, false);
            return;
        }
        connection = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder service) {
                open(browser, newSession(service));
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {}
        };
        Intent service = new Intent(TABS + "action.CustomTabsService").setPackage(browser);
        if (!bindService(service, connection, Context.BIND_AUTO_CREATE)) open(browser, false);
        // A browser that never answers must not leave the player on the first screen.
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                open(browser, false);
            }
        }, 4000);
    }

    /** The player's default browser if it can do this, otherwise the first one that can. */
    private String browser() {
        PackageManager packages = getPackageManager();
        Intent tabs = new Intent(TABS + "action.CustomTabsService");
        ResolveInfo usual = packages.resolveActivity(
                new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")), PackageManager.MATCH_DEFAULT_ONLY);
        if (usual != null) {
            String name = usual.activityInfo.packageName;
            if (packages.resolveService(new Intent(tabs).setPackage(name), 0) != null) return name;
        }
        for (ResolveInfo found : packages.queryIntentServices(tabs, 0)) return found.serviceInfo.packageName;
        return null;
    }

    private boolean newSession(IBinder service) {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(SERVICE);
            data.writeStrongBinder(session);
            service.transact(NEW_SESSION, data, reply, 0);
            reply.readException();
            boolean ok = reply.readInt() != 0;
            Log.i("RarerMe", "browser session: " + ok);
            return ok;
        } catch (Exception e) {
            Log.w("RarerMe", "no browser session", e);
            return false;
        } finally {
            data.recycle();
            reply.recycle();
        }
    }

    private void open(final String browser, final boolean fullScreen) {
        if (opened || isFinishing()) return;
        if (!inFront) {
            if (waiting == null) waiting = new Runnable() {
                @Override
                public void run() {
                    open(browser, fullScreen);
                }
            };
            return;
        }
        opened = true;
        Bundle extras = new Bundle();
        extras.putBinder(TABS + "extra.SESSION", fullScreen ? session : null);
        extras.putInt(TABS + "extra.TOOLBAR_COLOR", getResources().getColor(R.color.yellow));
        extras.putBoolean(TABS + "extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", fullScreen);
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.site)));
        view.setPackage(browser).putExtras(extras);
        startActivity(view);
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        if (waiting != null) waiting.run();
    }

    @Override
    protected void onPause() {
        inFront = false;
        super.onPause();
    }

    /** Reached by going back out of the site, or by leaving before it opened. */
    @Override
    protected void onRestart() {
        super.onRestart();
        if (opened) finish();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (connection != null) unbindService(connection);
        super.onDestroy();
    }
}
