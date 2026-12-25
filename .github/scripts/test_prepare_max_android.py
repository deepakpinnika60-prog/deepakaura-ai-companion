import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("max_android", Path(__file__).with_name("prepare-max-android.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class MaxAndroidTest(unittest.TestCase):
    def test_distinct_max_identity_and_minimal_permissions_without_changing_aura(self):
        original = (ROOT / "android/app/build.gradle").read_bytes()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(ROOT / "android", root / "android", ignore=shutil.ignore_patterns(".git", "build", ".gradle"))
            (root / "public").mkdir()
            shutil.copyfile(ROOT / "public/max-icon-192.png", root / "public/max-icon-192.png")
            module.prepare(root)
            app = root / "android/app"
            self.assertIn('applicationId "com.neuron.max"', (app / "build.gradle").read_text())
            strings = ET.parse(app / "src/main/res/values/strings.xml")
            self.assertEqual(strings.find("./string[@name='app_name']").text, "MAX")
            manifest = ET.parse(app / "src/main/AndroidManifest.xml")
            permissions = {node.get(module.ANDROID + "name") for node in manifest.findall("uses-permission")}
            self.assertNotIn("android.permission.READ_CONTACTS", permissions)
            self.assertNotIn("android.permission.CALL_PHONE", permissions)
            self.assertIsNone(manifest.find("./application/service"))
            self.assertNotIn("registerPlugin", (app / "src/main/java/com/jarvis/voiceassistant/MainActivity.java").read_text())
            self.assertEqual(manifest.find("application").get(module.ANDROID + "allowBackup"), "false")
            self.assertEqual((app / "src/main/res/mipmap-mdpi/ic_launcher.png").read_bytes(), (ROOT / "public/max-icon-192.png").read_bytes())
        self.assertEqual((ROOT / "android/app/build.gradle").read_bytes(), original)


if __name__ == "__main__":
    unittest.main()