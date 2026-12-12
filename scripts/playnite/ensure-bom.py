# -*- coding: utf-8 -*-
"""Playnite 的 PowerShell 脚本必须 UTF-8 带 BOM，否则宿主按 GBK 解析中文注释会整模块加载失败。
编辑工具不保留 BOM，所以每次改完 .psm1/.ps1 都跑一下这个。

用法：python ensure-bom.py <file> [<file> ...]
"""
import io
import os
import sys

BOM = b'\xef\xbb\xbf'

for path in sys.argv[1:]:
    if not os.path.isfile(path):
        print('skip (not a file):', path)
        continue
    raw = io.open(path, 'rb').read()
    body = raw[len(BOM):] if raw.startswith(BOM) else raw
    text = body.decode('utf-8').replace('\r\n', '\n')
    while '\n\n\n' in text:
        text = text.replace('\n\n\n', '\n\n')
    io.open(path, 'wb').write(BOM + text.replace('\n', '\r\n').encode('utf-8'))
    print('ok:', path)
