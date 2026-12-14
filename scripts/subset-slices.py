#!/usr/bin/env python3
"""依規格檔把一支來源字型裁成多個 woff2 切片（供 build-font-slices.mjs 呼叫）。

規格檔是 JSON：{"source": 字型路徑, "drop_features": [要拿掉的 OpenType feature…], "slices": [{"out": 輸出路徑, "unicodes": [碼位…]}…]}。
drop_features 缺省為空，保留全部 layout features。
來源讀一次，每個切片從同一份位元組重新載入，避免前一次的裁切改到下一次的輸入。
保留 layout features 與全部 name 紀錄（授權欄位 13、14 不能被裁掉），不改家族名。
需要 fontTools 與 brotli（pyftsubset 附帶的那個 Python 即有）。
"""
import io
import json
import sys

from fontTools import subset
from fontTools.ttLib import TTFont


def main(spec_path):
    with open(spec_path, encoding="utf8") as handle:
        spec = json.load(handle)
    with open(spec["source"], "rb") as handle:
        source_bytes = handle.read()
    drop = set(spec.get("drop_features", []))
    features = ["*"]
    if drop:
        probe = TTFont(io.BytesIO(source_bytes), lazy=True)
        tags = set()
        for table in ("GSUB", "GPOS"):
            if table in probe:
                tags.update(record.FeatureTag for record in probe[table].table.FeatureList.FeatureRecord)
        features = sorted(tags - drop)
        probe.close()
    for item in spec["slices"]:
        options = subset.Options()
        options.layout_features = features
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        options.notdef_outline = True
        options.glyph_names = False
        options.flavor = "woff2"
        font = TTFont(io.BytesIO(source_bytes), lazy=True)
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=item["unicodes"])
        subsetter.subset(font)
        subset.save_font(font, item["out"], options)
        font.close()
        print(f"{item['out']}  {len(item['unicodes'])}")


if __name__ == "__main__":
    main(sys.argv[1])
