# يصنع IBRA-MIND-<version>.zip: المثبّت + ملف الترحيب + تعليمات التنصيب
import json, sys, zipfile, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
exe = next((root / 'release').glob('*.exe'))
out = root / 'release' / f'IBRA-MIND-{version}.zip'
def txt(name):
    s = (root / 'release-kit' / name).read_text(encoding='utf-8')
    s = s.replace('{VERSION}', version).replace('{SETUP}', exe.name)
    return ('﻿' + s.replace('\r\n', '\n').replace('\n', '\r\n')).encode('utf-8')  # UTF-8 BOM + CRLF للمفكرة
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write(exe, exe.name)
    z.writestr('اقرأني - ترحيب Welcome.txt', txt('welcome.txt'))
    z.writestr('تعليمات التنصيب Install.txt', txt('install.txt'))
print(out)
