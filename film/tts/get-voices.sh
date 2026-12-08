#!/usr/bin/env bash
# Fetch the Piper voice models the narration needs.
#
# They are not in the repository: 85 MB each, identical for everyone, and one
# command away. Excluding them is only honest if getting them back is this easy,
# which is why this script exists rather than a sentence in a README.
#
# Usage:  ./get-voices.sh            # just the voice the film uses
#         ./get-voices.sh --all      # that one and the three alternates
set -euo pipefail
cd "$(dirname "$0")"
BASE=https://huggingface.co/rhasspy/piper-voices/resolve/main/en

# The voice the film is narrated in. British, because the captions use British
# spelling throughout and an American voice reads them as someone else's text.
VOICES=(en_GB/cori/high/en_GB-cori-high)

# The alternates, kept because "pleasant" is not a judgement a script can make.
# Swap one in with:  python3 narrate.py en_GB-jenny_dioco-medium
if [ "${1:-}" = "--all" ]; then
  VOICES+=(en_GB/jenny_dioco/medium/en_GB-jenny_dioco-medium
           en_US/amy/medium/en_US-amy-medium
           en_US/lessac/high/en_US-lessac-high)
fi

mkdir -p voices
for p in "${VOICES[@]}"; do
  name=$(basename "$p")
  for ext in onnx onnx.json; do
    if [ -s "voices/$name.$ext" ]; then
      echo "have   $name.$ext"
      continue
    fi
    echo "fetch  $name.$ext"
    # -f so a 404 fails loudly instead of leaving an HTML error page on disk
    # named like a model, which fails much later and much more confusingly.
    curl -fL --progress-bar -o "voices/$name.$ext.part" "$BASE/$p.$ext"
    mv "voices/$name.$ext.part" "voices/$name.$ext"
  done
done
echo
echo "Ready. Now:  python3 -m venv venv && ./venv/bin/pip install piper-tts"
echo "Then:        ./venv/bin/python narrate.py"
