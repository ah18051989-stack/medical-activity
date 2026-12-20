#!/bin/bash
cd /downloads || exit 1
F=$(ls *الولادة*.html | head -1)
google-chrome --headless --disable-gpu --hide-scrollbars --window-size=1400,2400 \
  --screenshot=/downloads/delivery-default.png "file:///downloads/$F" >/dev/null 2>&1
google-chrome --headless --disable-gpu --hide-scrollbars --window-size=1400,2400 \
  --screenshot=/downloads/delivery-filtered.png "file:///downloads/$F#net=CAIRO,DELTA_MED&type=cesarean" >/dev/null 2>&1
google-chrome --headless --disable-gpu --hide-scrollbars --window-size=390,2200 \
  --screenshot=/downloads/delivery-phone.png "file:///downloads/$F" >/dev/null 2>&1
ls -la delivery-default.png delivery-filtered.png delivery-phone.png
