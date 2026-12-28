#!/bin/zsh
cd "$(dirname "$0")"
(sleep 1; open http://localhost:8123) &
python3 serve.py
