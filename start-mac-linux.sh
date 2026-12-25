#!/usr/bin/env bash
# افتح التطبيق في المتصفح
dir="$(cd "$(dirname "$0")" && pwd)"
open "$dir/index.html" 2>/dev/null || xdg-open "$dir/index.html" 2>/dev/null || echo "افتح الملف: $dir/index.html"
