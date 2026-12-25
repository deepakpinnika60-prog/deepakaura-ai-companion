"""Prepare MAX in a disposable CI checkout, never in AURA's committed Android tree."""
from pathlib import Path
import shutil
import xml.etree.ElementTree as ET

APP_ID = "com.neuron.max"
ANDROID = "{http://schemas.android.com/apk/res/android}"


def prepare(root: Path) -> None:
    app = root / "android/app"
    gradle = app / "build.gradle"
    original = gradle.read_text()
    old = 'applicationId "com.jarvis.voiceassistant"'
    if old not in original:
        raise ValueError("Unexpected Android application ID; refusing to patch AURA blindly")
    gradle.write_text(original.replace(old, f'applicationId "{APP_ID}"', 1))

    res = app / "src/main/res"
    strings = res / "values/strings.xml"
    tree = ET.parse(strings)
    values = {"app_name": "MAX", "title_activity_main": "MAX", "package_name": APP_ID, "custom_url_scheme": APP_ID}
    for item in tree.getroot().findall("string"):
        if item.get("name") in values:
            item.text = values[item.get("name")]
    tree.write(strings, encoding="utf-8", xml_declaration=True)

    # Keep the Java namespace stable, but do not register AURA's phone-control plugin.
    activity = app / "src/main/java/com/jarvis/voiceassistant/MainActivity.java"
    activity.write_text("package com.jarvis.voiceassistant;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n")
    manifest = app / "src/main/AndroidManifest.xml"
    ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
    tree = ET.parse(manifest)
    main = tree.getroot()
    application = main.find("application")
    if application is None:
        raise ValueError("Android application missing")
    application.set(ANDROID + "allowBackup", "false")
    for service in list(application.findall("service")):
        application.remove(service)
    # MAX needs no phone-control, contacts, call, media-library or screen-capture permissions.
    allowed = {"INTERNET", "ACCESS_NETWORK_STATE", "RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "POST_NOTIFICATIONS", "VIBRATE"}
    for permission in list(main.findall("uses-permission")):
        if permission.get(ANDROID + "name", "").split(".")[-1] not in allowed:
            main.remove(permission)
    for queries in list(main.findall("queries")):
        main.remove(queries)
    tree.write(manifest, encoding="utf-8", xml_declaration=True)

    for folder in res.glob("mipmap-*"):
        if folder.name != "mipmap-anydpi-v26":
            for filename in ("ic_launcher.png", "ic_launcher_round.png"):
                shutil.copyfile(root / "public/max-icon-192.png", folder / filename)
    (res / "drawable/aura_max_foreground.xml").write_text('''<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <group android:translateX="22" android:translateY="22">
    <path android:fillColor="#00000000" android:strokeColor="#ff8a45" android:strokeWidth="3" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M32,23L32,15L25,15M22,23L42,23Q47,23 47,28L47,42Q47,47 42,47L22,47Q17,47 17,42L17,28Q17,23 22,23M12,32L12,40M52,32L52,40M25,33L25,38M39,33L39,38" />
  </group>
</vector>''')
    for filename in ("ic_launcher.xml", "ic_launcher_round.xml"):
        path = res / "mipmap-anydpi-v26" / filename
        tree = ET.parse(path)
        foreground = tree.getroot().find("foreground")
        if foreground is None:
            raise ValueError("Adaptive launcher foreground missing")
        foreground.set(ANDROID + "drawable", "@drawable/aura_max_foreground")
        tree.write(path, encoding="utf-8", xml_declaration=True)
    (res / "values/ic_launcher_background.xml").write_text('<resources><color name="ic_launcher_background">#281a13</color></resources>')
    # AURA's splash art must not appear in the independent MAX app.
    styles = res / "values/styles.xml"
    tree = ET.parse(styles)
    theme = tree.getroot().find("./style[@name='AppTheme.NoActionBarLaunch']")
    if theme is None:
        raise ValueError("Android launch theme missing")
    for item in list(theme):
        theme.remove(item)
    for name, value in {"windowSplashScreenBackground": "@color/ic_launcher_background", "windowSplashScreenAnimatedIcon": "@drawable/aura_max_foreground", "postSplashScreenTheme": "@style/AppTheme.NoActionBar"}.items():
        ET.SubElement(theme, "item", {"name": name}).text = value
    tree.write(styles, encoding="utf-8", xml_declaration=True)
    # No AURA Firebase file is reused under the distinct MAX application ID.
    (app / "google-services.json").unlink(missing_ok=True)


if __name__ == "__main__":
    prepare(Path(__file__).resolve().parents[2])